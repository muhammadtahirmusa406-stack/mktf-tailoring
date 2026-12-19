import { createClient as createSupabaseAdmin } from "@supabase/supabase-js";
import { generateHandoverCredentials } from "@/lib/paystack";

export type PaystackPaymentType = "deposit_80" | "full_100" | "balance_settlement";

export function getServiceSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    throw new Error("Missing SUPABASE_SERVICE_ROLE_KEY or NEXT_PUBLIC_SUPABASE_URL.");
  }
  return createSupabaseAdmin(url, serviceKey, { auth: { persistSession: false } });
}

export async function settleVerifiedPaystackTransaction(params: {
  reference: string;
  amountNgn: number;
  currency: string;
  metadata?: Record<string, any>;
}) {
  const { reference, amountNgn, currency, metadata } = params;
  if (
    !reference ||
    typeof currency !== "string" ||
    currency.toUpperCase() !== "NGN" ||
    !Number.isFinite(amountNgn) ||
    amountNgn <= 0
  ) {
    return { settled: false, reason: "Invalid reference, currency, or amount." };
  }

  const supabase = getServiceSupabase();
  const orderId = typeof metadata?.orderId === "string" ? metadata.orderId : undefined;
  const rawPaymentType = String(metadata?.paymentType || "full_100");
  const paymentType: PaystackPaymentType =
    rawPaymentType === "deposit_80" || rawPaymentType === "balance_settlement"
      ? rawPaymentType
      : "full_100";

  // Find order by metadata.orderId first (handles balance settlements), fallback to paystack_reference
  const query = supabase
    .from("orders")
    .select(
      "id, order_reference, total_price, amount_paid, payment_status, status, vendor_id, child_shop_id, fabric_handover_pin, fabric_amount_ngn, payment_verification_data"
    );

  const { data: order } = orderId
    ? await query.eq("id", orderId).maybeSingle()
    : await query.eq("paystack_reference", reference).maybeSingle();

  if (!order) {
    return { settled: false, reason: "Order not found." };
  }

  const existingPvd =
    typeof order.payment_verification_data === "object" && order.payment_verification_data !== null
      ? order.payment_verification_data
      : {};

  // Idempotency guard: prevent double-crediting if both verify callback and webhook arrive
  if (
    existingPvd?.paystack_refs?.includes(reference) ||
    (paymentType === "balance_settlement" && order.payment_status === "100%_FULLY_PAID")
  ) {
    return { settled: true, duplicate: true, orderReference: order.order_reference };
  }

  const totalPrice = Number(order.total_price || 0);
  const currentPaid = Number(order.amount_paid || 0);
  const remainingBalance = Math.max(0, totalPrice - currentPaid);

  let nextAmountPaid = currentPaid;
  let nextPaymentStatus = order.payment_status;
  let nextPaymentChoice = paymentType === "deposit_80" ? "80_PERCENT_DEPOSIT" : "100_PERCENT_FULL";
  let nextStatus = order.status;

  if (paymentType === "balance_settlement") {
    if (amountNgn + 1 < remainingBalance) {
      return { settled: false, reason: `Underpaid balance: got ₦${amountNgn}, expected ₦${remainingBalance}.` };
    }
    nextAmountPaid = totalPrice;
    nextPaymentStatus = "100%_FULLY_PAID";
    nextPaymentChoice = "100_PERCENT_FULL";
    if (String(order.status || "").toUpperCase().trim() === "SEWING") {
      nextStatus = "READY FOR PICKUP";
    }
  } else if (paymentType === "deposit_80") {
    const expectedDeposit = Math.round(totalPrice * 0.8);
    if (amountNgn + 1 < expectedDeposit) {
      return { settled: false, reason: `Underpaid deposit: got ₦${amountNgn}, expected ₦${expectedDeposit}.` };
    }
    nextAmountPaid = Math.max(currentPaid, amountNgn);
    nextPaymentStatus = amountNgn >= totalPrice ? "100%_FULLY_PAID" : "80%_DEPOSIT_PAID";
    if (["NEW", "PENDING_QUOTE", "QUOTE_ACCEPTED"].includes(String(order.status || "").toUpperCase())) {
      nextStatus = "CUTTING";
    }
  } else {
    if (amountNgn + 1 < totalPrice) {
      return { settled: false, reason: `Underpaid total: got ₦${amountNgn}, expected ₦${totalPrice}.` };
    }
    nextAmountPaid = totalPrice;
    nextPaymentStatus = "100%_FULLY_PAID";
    if (["NEW", "PENDING_QUOTE", "QUOTE_ACCEPTED"].includes(String(order.status || "").toUpperCase())) {
      nextStatus = "CUTTING";
    }
  }

  const hasDealerFabric = Boolean(order.vendor_id) && Number(order.fabric_amount_ngn || 0) > 0;
  const creds = hasDealerFabric && !order.fabric_handover_pin ? generateHandoverCredentials() : null;
  const refs = Array.isArray(existingPvd.paystack_refs) ? existingPvd.paystack_refs : [];

  const updatePayload: Record<string, any> = {
    amount_paid: nextAmountPaid,
    payment_status: nextPaymentStatus,
    payment_choice: nextPaymentChoice,
    status: nextStatus,
    paystack_reference: reference,
    transaction_reference: reference,
    payment_verification_data: {
      ...existingPvd,
      provider: "paystack",
      paystack_refs: [...refs, reference],
      last_settled_at: new Date().toISOString(),
      last_payment_type: paymentType,
    },
    updated_at: new Date().toISOString(),
    ...(creds
      ? {
          fabric_handover_pin: creds.pin,
          fabric_handover_token: creds.token,
          fabric_handover_status: "pending",
          dealer_payout_status: "pending",
        }
      : !hasDealerFabric && !order.fabric_handover_pin
      ? {
          fabric_handover_status: "not_required",
          dealer_payout_status: "not_applicable",
        }
      : {}),
  };

  if (metadata?.isCustomQuoteDeposit) {
    updatePayload.quote_status = "DEPOSIT_PAID";
  }

  const { error: updateError } = await supabase.from("orders").update(updatePayload).eq("id", order.id);
  if (updateError) {
    console.error("[settleVerifiedPaystackTransaction] Failed to update order:", updateError.message);
    return { settled: false, reason: "Failed to persist payment settlement." };
  }

  // Notify Admins, Branch Shop, and Fabric Vendor via service role (works even when webhook fires with no session cookie)
  const { data: admins } = await supabase
    .from("profiles")
    .select("id")
    .in("role", ["admin", "master_admin"]);

  const notifications: Array<Record<string, any>> = [];
  const title =
    paymentType === "balance_settlement"
      ? "Balance Paid via Paystack"
      : "Paystack Payment Confirmed";
  const body = `₦${Math.round(amountNgn).toLocaleString()} verified for #${order.order_reference} (${nextPaymentStatus}).`;

  for (const a of admins || []) {
    notifications.push({
      user_id: a.id,
      event_type: "order_update",
      sound_preset: "standard",
      title,
      body,
      action_url: "/admin/orders",
    });
  }

  if (order.child_shop_id) {
    const { data: shop } = await supabase
      .from("child_shops")
      .select("owner_profile_id")
      .eq("id", order.child_shop_id)
      .maybeSingle();
    if (shop?.owner_profile_id) {
      notifications.push({
        user_id: shop.owner_profile_id,
        event_type: "order_update",
        sound_preset: "standard",
        title,
        body,
        action_url: "/shop/dashboard",
      });
    }
  }

  if (order.vendor_id && paymentType !== "balance_settlement") {
    const { data: vendor } = await supabase
      .from("vendor_partners")
      .select("owner_profile_id")
      .eq("id", order.vendor_id)
      .maybeSingle();
    if (vendor?.owner_profile_id) {
      notifications.push({
        user_id: vendor.owner_profile_id,
        event_type: "order_update",
        sound_preset: "standard",
        title: "Order Deposit Verified (Paystack)",
        body: `Customer paid for #${order.order_reference}. Prepare fabric/design dispatch!`,
        action_url: "/vendor/dashboard",
      });
    }
  }

  if (notifications.length > 0) {
    await supabase.from("app_notifications").insert(notifications);
  }

  return {
    settled: true,
    orderReference: order.order_reference,
    paymentStatus: nextPaymentStatus,
    status: nextStatus,
  };
}
