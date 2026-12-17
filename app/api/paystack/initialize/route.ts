import { NextResponse } from "next/server";
import { initializePaystackPayment } from "@/lib/paystack";
import { getServiceSupabase, type PaystackPaymentType } from "@/lib/paystack-settle";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const orderIdOrRef = String(body?.orderId || body?.orderReference || "").trim();
    const paymentType = (body?.paymentType || "deposit_80") as PaystackPaymentType;
    const customerEmail = String(body?.email || "").trim() || "customer@mktftailoring.com";

    if (!orderIdOrRef) {
      return NextResponse.json({ error: "orderId or orderReference is required." }, { status: 400 });
    }

    const supabase = getServiceSupabase();
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(orderIdOrRef);

    const { data: order, error } = await supabase
      .from("orders")
      .select("id, order_reference, total_price, amount_paid, payment_status, is_custom_design, quote_status")
      .eq(isUuid ? "id" : "order_reference", orderIdOrRef)
      .maybeSingle();

    if (error || !order) {
      return NextResponse.json({ error: "Order not found." }, { status: 404 });
    }

    const totalPrice = Number(order.total_price || 0);
    const amountPaid = Number(order.amount_paid || 0);
    if (totalPrice <= 0) {
      return NextResponse.json({ error: "Order total is not finalized yet." }, { status: 400 });
    }

    let amountNgn = 0;
    if (paymentType === "balance_settlement") {
      amountNgn = Math.max(0, totalPrice - amountPaid);
      if (amountNgn <= 0) {
        return NextResponse.json({ error: "This order is already fully paid." }, { status: 400 });
      }
    } else if (paymentType === "deposit_80") {
      amountNgn = Math.round(totalPrice * 0.8);
    } else {
      amountNgn = totalPrice;
    }

    const reference = `MKTF-${order.order_reference}-${paymentType.toUpperCase()}-${Date.now()}`;
    const origin = request.headers.get("origin") || process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
    const callbackUrl = `${origin}/track?ref=${encodeURIComponent(order.order_reference)}&paystack_ref=${encodeURIComponent(reference)}`;

    const init = await initializePaystackPayment({
      email: customerEmail,
      amountNgn,
      reference,
      callbackUrl,
      metadata: {
        orderId: order.id,
        orderReference: order.order_reference,
        paymentType,
        isCustomQuoteDeposit: Boolean(order.is_custom_design && paymentType !== "balance_settlement"),
      },
    });

    await supabase
      .from("orders")
      .update({ paystack_reference: reference })
      .eq("id", order.id);

    return NextResponse.json({
      authorizationUrl: init.authorization_url,
      reference: init.reference,
      amountNgn,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Failed to initialize Paystack payment." }, { status: 500 });
  }
}
