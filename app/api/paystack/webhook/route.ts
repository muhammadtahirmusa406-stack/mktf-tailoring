import { NextResponse } from "next/server";
import { verifyPaystackWebhookSignature } from "@/lib/paystack";
import { getServiceSupabase, settleVerifiedPaystackTransaction } from "@/lib/paystack-settle";

export async function POST(request: Request) {
  try {
    const rawBody = await request.text();
    const signature = request.headers.get("x-paystack-signature");

    if (!verifyPaystackWebhookSignature(rawBody, signature)) {
      return NextResponse.json({ error: "Invalid Paystack signature." }, { status: 401 });
    }

    let event: { event?: string; data?: Record<string, any> };
    try {
      event = JSON.parse(rawBody);
    } catch {
      return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
    }

    const supabase = getServiceSupabase();

    if (event.event === "charge.success") {
      const data = event.data;
      await settleVerifiedPaystackTransaction({
        reference: String(data?.reference || ""),
        amountNgn: Number(data?.amount || 0) / 100,
        currency: String(data?.currency || "").toUpperCase(),
        metadata: data?.metadata,
      });
    } else if (event.event === "transfer.success") {
      const ref = event.data?.reference;
      if (ref) {
        await supabase
          .from("orders")
          .update({
            dealer_payout_status: "paid",
            dealer_payout_paid_at: new Date().toISOString(),
          })
          .eq("dealer_payout_reference", ref);
      }
    } else if (event.event === "transfer.failed" || event.event === "transfer.reversed") {
      const ref = event.data?.reference;
      if (ref) {
        await supabase
          .from("orders")
          .update({ dealer_payout_status: "failed" })
          .eq("dealer_payout_reference", ref);
      }
    }

    return NextResponse.json({ received: true });
  } catch (err) {
    console.error("[paystack/webhook] Error:", err);
    return NextResponse.json({ error: "Webhook processing failed." }, { status: 500 });
  }
}
