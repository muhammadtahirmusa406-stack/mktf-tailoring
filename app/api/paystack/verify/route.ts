import { NextResponse } from "next/server";
import { verifyPaystackPayment } from "@/lib/paystack";
import { settleVerifiedPaystackTransaction } from "@/lib/paystack-settle";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const reference = String(searchParams.get("reference") || "").trim();

    if (!reference) {
      return NextResponse.json({ error: "Missing payment reference." }, { status: 400 });
    }

    const tx = await verifyPaystackPayment(reference);
    if (tx.status !== "success") {
      return NextResponse.json({ verified: false, status: tx.status }, { status: 400 });
    }

    const result = await settleVerifiedPaystackTransaction({
      reference: tx.reference,
      amountNgn: Number(tx.amount || 0) / 100,
      currency: "NGN",
      metadata: tx.metadata,
    });

    return NextResponse.json({ verified: true, ...result });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Failed to verify Paystack transaction." }, { status: 500 });
  }
}
