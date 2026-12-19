import { NextResponse } from "next/server";
import { verifyPaystackPayment } from "@/lib/paystack";
import { settleVerifiedPaystackTransaction } from "@/lib/paystack-settle";

const REFERENCE_REGEX = /^[A-Za-z0-9._-]{6,120}$/;

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const reference = String(searchParams.get("reference") || "").trim();

    if (!reference || !REFERENCE_REGEX.test(reference)) {
      return NextResponse.json({ error: "Invalid or missing payment reference." }, { status: 400 });
    }

    const tx = await verifyPaystackPayment(reference);
    if (tx.status !== "success") {
      return NextResponse.json({ verified: false, status: tx.status }, { status: 400 });
    }

    const result = await settleVerifiedPaystackTransaction({
      reference: tx.reference,
      amountNgn: Number(tx.amount || 0) / 100,
      currency: String(tx.currency || "").toUpperCase(),
      metadata: tx.metadata,
    });

    return NextResponse.json({ verified: result.settled, ...result });
  } catch (err) {
    console.error("[paystack/verify] Error:", err);
    return NextResponse.json({ error: "Failed to verify Paystack transaction." }, { status: 500 });
  }
}
