import { createClient } from "@/lib/supabase/server";

export type NotificationBannerStyle = "standard" | "celebration";

export type AppNotificationEventType =
  | "order_update"
  | "negotiation_reply"
  | "negotiation_accepted"
  | "handover_ready"
  | "system_alert";

export interface SendAppNotificationInput {
  userId: string;
  eventType: AppNotificationEventType;
  title: string;
  body: string;
  actionUrl?: string;
  metadata?: Record<string, unknown>;
}

export async function sendAppNotification(input: SendAppNotificationInput) {
  try {
    if (!input.userId) return;
    const supabase = await createClient();
    const bannerStyle: NotificationBannerStyle =
      input.eventType === "negotiation_accepted" ? "celebration" : "standard";

    const { error } = await supabase.from("app_notifications").insert({
      user_id: input.userId,
      event_type: input.eventType,
      sound_preset: bannerStyle,
      title: input.title,
      body: input.body,
      action_url: input.actionUrl ?? null,
      metadata: input.metadata ?? {},
    });

    if (error) {
      console.error("[sendAppNotification] Insert failed:", error.message);
    }
  } catch (err) {
    console.error("[sendAppNotification] Unexpected error:", err);
  }
}

export async function sendBatchNotifications(inputs: SendAppNotificationInput[]) {
  const seen = new Set<string>();
  const unique = inputs.filter((item) => {
    if (!item.userId) return false;
    const key = `${item.userId}:${item.eventType}:${item.title}:${item.body}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  await Promise.all(unique.map((item) => sendAppNotification(item)));
}

export async function getAllAdminUserIds(): Promise<string[]> {
  const supabase = await createClient();
  const { data: admins } = await supabase
    .from("profiles")
    .select("id")
    .in("role", ["admin", "master_admin"]);
  return (admins || []).map((a) => a.id).filter(Boolean);
}

/**
 * Resolves auth.users IDs for ALL parties connected to an order:
 * Customer, Fabric/Design Vendor, Assigned Child Shop Owner, and Master Admins.
 */
export async function resolveOrderPartyUserIds(orderIdOrRef: string): Promise<{
  orderRef: string;
  customerUserId: string | null;
  vendorUserId: string | null;
  shopOwnerUserId: string | null;
  adminUserIds: string[];
}> {
  const supabase = await createClient();
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(orderIdOrRef);

  const { data: order } = await supabase
    .from("orders")
    .select("*")
    .eq(isUuid ? "id" : "order_reference", orderIdOrRef)
    .maybeSingle();

  const orderRef = order?.order_reference || orderIdOrRef;
  let customerUserId: string | null = order?.customer_id || order?.user_id || null;

  if (!customerUserId && order) {
    const rawPhone = String(order.customer_phone || order.phone || "").trim();
    const rawEmail = String(order.customer_email || order.email || "").trim().toLowerCase();

    if (rawPhone) {
      const digits = rawPhone.replace(/\D/g, "");
      const suffix = digits.slice(-10);
      if (suffix.length >= 7) {
        const { data: profByPhone } = await supabase
          .from("profiles")
          .select("id")
          .or(`phone_e164.ilike.%${suffix},phone.ilike.%${suffix}`)
          .limit(1)
          .maybeSingle();
        if (profByPhone?.id) customerUserId = profByPhone.id;
      }
    }

    if (!customerUserId && rawEmail) {
      const { data: profByEmail } = await supabase
        .from("profiles")
        .select("id")
        .ilike("email", rawEmail)
        .limit(1)
        .maybeSingle();
      if (profByEmail?.id) customerUserId = profByEmail.id;
    }
  }

  let vendorUserId: string | null = null;
  if (order?.vendor_id) {
    const { data: vendor } = await supabase
      .from("vendor_partners")
      .select("owner_profile_id")
      .eq("id", order.vendor_id)
      .maybeSingle();
    vendorUserId = vendor?.owner_profile_id || null;
  }

  let shopOwnerUserId: string | null = null;
  if (order?.child_shop_id) {
    const { data: shop } = await supabase
      .from("child_shops")
      .select("owner_profile_id")
      .eq("id", order.child_shop_id)
      .maybeSingle();
    shopOwnerUserId = shop?.owner_profile_id || null;
  }

  const adminUserIds = await getAllAdminUserIds();

  return { orderRef, customerUserId, vendorUserId, shopOwnerUserId, adminUserIds };
}

/**
 * Broadcasts a new order alert to Admins, the Vendor (if fabric/design selected), and the Customer.
 */
export async function notifyNewOrderToAllParties(params: {
  orderIdOrRef: string;
  customerName: string;
  totalAmountNgn: number;
  isCustomQuote?: boolean;
}) {
  const { orderRef, customerUserId, vendorUserId, shopOwnerUserId, adminUserIds } =
    await resolveOrderPartyUserIds(params.orderIdOrRef);

  const amountFmt =
    params.totalAmountNgn > 0 ? ` (₦${Math.round(params.totalAmountNgn).toLocaleString()})` : "";
  const notifications: SendAppNotificationInput[] = [];

  for (const adminId of adminUserIds) {
    notifications.push({
      userId: adminId,
      eventType: params.isCustomQuote ? "negotiation_reply" : "order_update",
      title: params.isCustomQuote ? "New Custom Design Quote Request" : "New Order Placed",
      body: `${params.customerName || "Customer"} submitted #${orderRef}${amountFmt}.`,
      actionUrl: "/admin/orders",
    });
  }

  if (vendorUserId) {
    notifications.push({
      userId: vendorUserId,
      eventType: "order_update",
      title: "New Marketplace Order Alert",
      body: `Your item was ordered on #${orderRef}. Prepare fabric/design dispatch!`,
      actionUrl: "/vendor/dashboard",
    });
  }

  if (shopOwnerUserId) {
    notifications.push({
      userId: shopOwnerUserId,
      eventType: "order_update",
      title: "New Branch Order Assigned",
      body: `Order #${orderRef} has been routed to your workshop.`,
      actionUrl: "/shop/dashboard",
    });
  }

  if (customerUserId) {
    notifications.push({
      userId: customerUserId,
      eventType: "order_update",
      title: params.isCustomQuote ? "Custom Quote Request Received" : "Order Confirmed!",
      body: params.isCustomQuote
        ? `We received your custom design request #${orderRef}. Our atelier will send a quote shortly.`
        : `Your bespoke order #${orderRef}${amountFmt} is confirmed and entering production!`,
      actionUrl: `/track?ref=${encodeURIComponent(orderRef)}`,
    });
  }

  await sendBatchNotifications(notifications);
}

/**
 * Notifies ALL parties when a negotiation price is accepted (device default sound + celebration banner).
 */
export async function notifyNegotiationAcceptedToBothParties(params: {
  orderIdOrRef: string;
  agreedDesignPrice: number;
  combinedTotal: number;
}) {
  const { orderRef, customerUserId, vendorUserId, shopOwnerUserId, adminUserIds } =
    await resolveOrderPartyUserIds(params.orderIdOrRef);

  const designFmt = `₦${Math.round(params.agreedDesignPrice).toLocaleString()}`;
  const totalFmt = `₦${Math.round(params.combinedTotal).toLocaleString()}`;
  const notifications: SendAppNotificationInput[] = [];

  if (customerUserId) {
    notifications.push({
      userId: customerUserId,
      eventType: "negotiation_accepted",
      title: "Negotiation Accepted! 🎉",
      body: `Design quote of ${designFmt} (Total: ${totalFmt}) for #${orderRef} is locked in! Ready for deposit.`,
      actionUrl: `/track?ref=${encodeURIComponent(orderRef)}`,
      metadata: { orderRef, combinedTotal: params.combinedTotal },
    });
  }

  if (vendorUserId) {
    notifications.push({
      userId: vendorUserId,
      eventType: "negotiation_accepted",
      title: "Custom Order Quote Agreed! 🎉",
      body: `Customer & Atelier agreed on #${orderRef} (${totalFmt}). Fabric/design order moving forward!`,
      actionUrl: "/vendor/dashboard",
      metadata: { orderRef, combinedTotal: params.combinedTotal },
    });
  }

  const staffRecipients = Array.from(
    new Set([...adminUserIds, ...(shopOwnerUserId ? [shopOwnerUserId] : [])])
  );
  for (const staffId of staffRecipients) {
    notifications.push({
      userId: staffId,
      eventType: "negotiation_accepted",
      title: "Negotiation Deal Closed! 🎉",
      body: `Order #${orderRef} agreed at ${designFmt} (Total: ${totalFmt}). Production deposit unlocked!`,
      actionUrl: "/admin/orders",
      metadata: { orderRef, combinedTotal: params.combinedTotal },
    });
  }

  await sendBatchNotifications(notifications);
}
