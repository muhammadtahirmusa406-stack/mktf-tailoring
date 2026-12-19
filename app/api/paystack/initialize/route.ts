import { NextResponse } from "next/server";
import { initializePaystackPayment } from "@/lib/paystack";
import { getServiceSupabase, type PaystackPaymentType } from "@/lib/paystack-settle";
import { isUuid } from "@/lib/security/auth-guards";
import { getSafeOrigin } from "@/lib/security/safe-redirect";

const ALLOWED_PAYMENT_TYPES = new Set<PaystackPaymentType>([
  "deposit_80",
  "full_100",
  "balance_settlement",
]);

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(request: Request) {
  try {
    let body: Record<string, unknown>;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
    }

    const orderIdOrRef = String(body?.orderId || body?.orderReference || "").trim();
    const rawPaymentType = String(body?.paymentType || "deposit_80").trim() as PaystackPaymentType;
    const rawEmail = String(body?.email || "").trim().toLowerCase();
    const customerEmail = EMAIL_REGEX.test(rawEmail) ? rawEmail : "customer@mktftailoring.com";

    if (!orderIdOrRef) {
      return NextResponse.json({ error: "orderId or orderReference is required." }, { status: 400 });
    }

    if (!ALLOWED_PAYMENT_TYPES.has(rawPaymentType)) {
      return NextResponse.json({ error: "Invalid paymentType." }, { status: 400 });
    }
    const paymentType = rawPaymentType;

    const supabase = getServiceSupabase();

    const { data: order, error } = await supabase
      .from("orders")
      .select("id, order_reference, total_price, amount_paid, payment_status, is_custom_design, quote_status")
      .eq(isUuid(orderIdOrRef) ? "id" : "order_reference", orderIdOrRef)
      .maybeSingle();

    if (error || !order) {
      return NextResponse.json({ error: "Order not found." }, { status: 404 });
    }

    const totalPrice = Number(order.total_price || 0);
    const amountPaid = Number(order.amount_paid || 0);
    if (!Number.isFinite(totalPrice) || totalPrice <= 0) {
      return NextResponse.json({ error: "Order total is not finalized yet." }, { status: 400 });
    }

    const remainingBalance = Math.max(0, totalPrice - amountPaid);
    if (order.payment_status === "100%_FULLY_PAID" || order.payment_status === "paid" || remainingBalance <= 0) {
      return NextResponse.json({ error: "This order is already fully paid." }, { status: 400 });
    }

    let amountNgn = 0;
    if (paymentType === "balance_settlement") {
      amountNgn = remainingBalance;
    } else if (amountPaid > 0) {
      return NextResponse.json(
        { error: "A partial payment already exists on this order. Use balance_settlement instead." },
        { status: 400 }
      );
    } else if (paymentType === "deposit_80") {
      amountNgn = Math.round(totalPrice * 0.8);
    } else {
      amountNgn = totalPrice;
    }

    const reference = `MKTF-${order.order_reference}-${paymentType.toUpperCase()}-${Date.now()}`;
    const origin = getSafeOrigin(request.url);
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

    const { error: updateErr } = await supabase
      .from("orders")
      .update({ paystack_reference: reference })
      .eq("id", order.id);

    if (updateErr) {
      console.error("[paystack/initialize] Failed to store reference:", updateErr.message);
    }

    return NextResponse.json({
      authorizationUrl: init.authorization_url,
      reference: init.reference,
      amountNgn,
    });
  } catch (err) {
    console.error("[paystack/initialize] Error:", err);
    return NextResponse.json({ error: "Failed to initialize Paystack payment." }, { status: 500 });
  }
}
