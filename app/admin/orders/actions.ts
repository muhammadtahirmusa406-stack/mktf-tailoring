'use server';

import { revalidatePath } from 'next/cache';
import { isUuid, requireAdmin, requireStaff } from '@/lib/security/auth-guards';
import { sendAppNotification, sendBatchNotifications, resolveOrderPartyUserIds, notifyNegotiationAcceptedToBothParties } from '@/lib/notifications/send-notification';

export type ActionResult = {
  success: boolean;
  error?: string;
};

const ALLOWED_ORDER_STATUSES = new Set([
  'NEW',
  'PENDING_QUOTE',
  'QUOTE_SENT',
  'QUOTE_ACCEPTED',
  'CUTTING',
  'EMBROIDERY',
  'SEWING',
  'READY FOR PICKUP',
  'READY',
  'COMPLETED',
  'DELIVERED',
  'CANCELLED',
]);

// 1. Update Order Lifecycle Status (Callable from JS)
export async function updateOrderStatusAction(
  orderId: string,
  nextStatus: string
): Promise<ActionResult> {
  if (!orderId || !nextStatus) {
    return { success: false, error: 'Order reference and target status are required.' };
  }

  const normalizedCheck = nextStatus.trim().toUpperCase();
  if (!ALLOWED_ORDER_STATUSES.has(normalizedCheck)) {
    return { success: false, error: `Invalid order status: ${nextStatus}` };
  }

  const auth = await requireStaff();
  if (!auth.ok) {
    return { success: false, error: auth.error };
  }
  const supabase = auth.supabase;

  const baseQuery = supabase
    .from('orders')
    .select('id, order_reference, total_price, amount_paid, payment_status, child_shop_id');
  const { data: order, error: fetchError } = await (isUuid(orderId)
    ? baseQuery.eq('id', orderId)
    : baseQuery.eq('order_reference', orderId)
  ).single();

  if (fetchError || !order) {
    return { success: false, error: 'Order not found in workshop records.' };
  }

  if (!auth.isAdmin && order.child_shop_id !== auth.shopId) {
    return { success: false, error: 'Unauthorized: Order is not assigned to your branch.' };
  }

  // Financial Gate: block READY FOR PICKUP and COMPLETED unless 100% paid
  const normalizedStatus = nextStatus.trim().toUpperCase();
  if (
    normalizedStatus === 'READY FOR PICKUP' ||
    normalizedStatus === 'READY' ||
    normalizedStatus === 'COMPLETED' ||
    normalizedStatus === 'DELIVERED'
  ) {
    const balance = Number(order.total_price) - Number(order.amount_paid);
    const isPaid =
      order.payment_status === '100%_FULLY_PAID' ||
      order.payment_status === 'paid' ||
      balance <= 0;

    if (!isPaid) {
      return {
        success: false,
        error: `Financial Gate Active: Customer still owes ₦${balance.toLocaleString()}. Settle balance between Tailoring & Stitch and Ready for Pickup.`,
      };
    }
  }

  const { error: updateError } = await supabase
    .from('orders')
    .update({
      status: nextStatus,
      updated_at: new Date().toISOString(),
    })
    .eq('id', order.id);

  if (updateError) {
    return { success: false, error: updateError.message };
  }

  revalidatePath('/admin/orders');
  revalidatePath('/admin');
  revalidatePath('/staff/branch-floor');
  revalidatePath('/shop/dashboard');
  const parties = await resolveOrderPartyUserIds(order.id);
  if (parties.customerUserId) {
    await sendAppNotification({
      userId: parties.customerUserId,
      eventType: 'order_update',
      title: 'Order Status Updated',
      body: `Order #${parties.orderRef} is now ${nextStatus}.`,
      actionUrl: `/track?ref=${encodeURIComponent(parties.orderRef)}`,
    });
  }

  revalidatePath('/track');

  return { success: true };
}

// Form-compatible wrapper for single status updates
export async function updateOrderStatusFormAction(formData: FormData): Promise<void> {
  const orderId = ((formData.get('orderId') as string) || (formData.get('orderRef') as string) || '').trim();
  const nextStatus = ((formData.get('status') as string) || '').trim();
  if (orderId && nextStatus) {
    await updateOrderStatusAction(orderId, nextStatus);
  }
}

// 2. Confirm Final Cash Balance Payment
export async function confirmFinalPaymentAction(orderId: string, _totalPrice?: number): Promise<ActionResult> {
  const auth = await requireAdmin();
  if (!auth.ok) {
    return { success: false, error: auth.error };
  }
  const supabase = auth.supabase;

  const { data: order, error: fetchErr } = await supabase
    .from('orders')
    .select('id, total_price')
    .eq('id', orderId)
    .single();

  if (fetchErr || !order) {
    return { success: false, error: 'Order not found.' };
  }

  const { error } = await supabase
    .from('orders')
    .update({
      amount_paid: order.total_price,
      payment_status: '100%_FULLY_PAID',
      updated_at: new Date().toISOString(),
    })
    .eq('id', order.id);

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath('/admin/orders');
  revalidatePath('/admin');
  revalidatePath('/staff/branch-floor');
  revalidatePath('/shop/dashboard');
  const payParties = await resolveOrderPartyUserIds(order.id);
  await sendBatchNotifications([
    ...(payParties.customerUserId
      ? [{
          userId: payParties.customerUserId,
          eventType: 'order_update' as const,
          title: 'Full Payment Confirmed',
          body: `Final payment for order #${payParties.orderRef} is verified (100% Paid).`,
          actionUrl: `/track?ref=${encodeURIComponent(payParties.orderRef)}`,
        }]
      : []),
    ...(payParties.shopOwnerUserId
      ? [{
          userId: payParties.shopOwnerUserId,
          eventType: 'order_update' as const,
          title: 'Order Balance Cleared',
          body: `Customer balance for #${payParties.orderRef} is 100% settled. Ready for pickup/handover.`,
          actionUrl: '/shop/dashboard',
        }]
      : []),
  ]);

  revalidatePath('/track');

  return { success: true };
}

// 3. Assign or Transfer Order to Child Shop (Callable from JS)
export async function assignOrderToShopAction(
  orderId: string,
  shopId: string | null
): Promise<{ success: boolean; error?: string }> {
  try {
    if (!orderId) {
      return { success: false, error: 'Order reference is required.' };
    }

    const auth = await requireAdmin();
    if (!auth.ok) {
      return { success: false, error: auth.error };
    }
    const supabase = auth.supabase;

    const updateQuery = supabase
      .from('orders')
      .update({
        child_shop_id: shopId,
        updated_at: new Date().toISOString(),
      });
    const { error } = await (isUuid(orderId)
      ? updateQuery.eq('id', orderId)
      : updateQuery.eq('order_reference', orderId));

    if (error) {
      return { success: false, error: error.message };
    }

    revalidatePath('/admin/orders');
    revalidatePath('/admin');
    revalidatePath('/staff/branch-floor');
    if (shopId) {
      const parties = await resolveOrderPartyUserIds(orderId);
      if (parties.shopOwnerUserId) {
        await sendAppNotification({
          userId: parties.shopOwnerUserId,
          eventType: 'order_update',
          title: 'New Workshop Order Assigned',
          body: `Order #${parties.orderRef} has been assigned to your branch floor.`,
          actionUrl: '/shop/dashboard',
        });
      }
    }

    revalidatePath('/shop/dashboard');
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}

// Form-compatible wrapper for shop assignment
export async function assignOrderToShopFormAction(formData: FormData): Promise<void> {
  const orderRef = ((formData.get('orderRef') as string) || (formData.get('orderId') as string) || '').trim();
  const rawShop = formData.get('childShopId') as string;
  const shopId = rawShop && rawShop !== 'UNASSIGNED' ? rawShop.trim() : null;
  if (orderRef) {
    await assignOrderToShopAction(orderRef, shopId);
  }
}

// 4. Bulk Advance Selected Orders (Callable from JS)
export async function bulkAdvanceOrdersAction(
  orderIds: string[]
): Promise<{ success: boolean; advancedCount: number; errors: string[] }> {
  try {
    if (!orderIds || orderIds.length === 0) {
      return { success: false, advancedCount: 0, errors: ['No orders selected'] };
    }

    const auth = await requireAdmin();
    if (!auth.ok) {
      return { success: false, advancedCount: 0, errors: [auth.error] };
    }
    const supabase = auth.supabase;
    const STAGES_SEQUENCE = ['NEW', 'CUTTING', 'EMBROIDERY', 'SEWING', 'READY FOR PICKUP', 'COMPLETED'];

    const { data: orders, error: fetchErr } = await supabase
      .from('orders')
      .select('id, order_reference, status, total_price, amount_paid, payment_status')
      .in('id', orderIds);

    if (fetchErr || !orders) {
      return { success: false, advancedCount: 0, errors: [fetchErr?.message || 'Failed to fetch orders'] };
    }

    let advancedCount = 0;
    const errors: string[] = [];

    for (const ord of orders) {
      const currentIdx = STAGES_SEQUENCE.indexOf(ord.status);
      const nextStage = STAGES_SEQUENCE[currentIdx + 1];

      if (!nextStage) {
        continue;
      }

      // Financial Gate enforcement before Ready for Pickup / Handover
      if (
        nextStage === 'READY FOR PICKUP' ||
        nextStage === 'READY' ||
        nextStage === 'COMPLETED' ||
        nextStage === 'DELIVERED'
      ) {
        const balance = Number(ord.total_price) - Number(ord.amount_paid);
        const isPaid = ord.payment_status === '100%_FULLY_PAID' || balance <= 0;
        if (!isPaid) {
          errors.push(ord.order_reference + ': Blocked before Ready for Pickup (₦' + balance.toLocaleString() + ' unpaid)');
          continue;
        }
      }

      const { error: updErr } = await supabase
        .from('orders')
        .update({ status: nextStage, updated_at: new Date().toISOString() })
        .eq('id', ord.id);

      if (updErr) {
        errors.push(ord.order_reference + ': ' + updErr.message);
      } else {
        advancedCount++;
        const parties = await resolveOrderPartyUserIds(ord.id);
        if (parties.customerUserId) {
          await sendAppNotification({
            userId: parties.customerUserId,
            eventType: 'order_update',
            title: 'Order Progress Update',
            body: `Order #${parties.orderRef} moved to ${nextStage}.`,
            actionUrl: `/track?ref=${encodeURIComponent(parties.orderRef)}`,
          });
        }
      }
    }

    revalidatePath('/admin/orders');
    revalidatePath('/admin');
    revalidatePath('/staff/branch-floor');
    revalidatePath('/shop/dashboard');
    revalidatePath('/track');

    return { success: true, advancedCount, errors };
  } catch (err: any) {
    return { success: false, advancedCount: 0, errors: [err.message] };
  }
}

// Form-compatible wrapper for bulk updates in OrdersListClient
export async function bulkUpdateOrderStatusAction(formData: FormData): Promise<void> {
  const rawRefs = (formData.get('orderRefs') as string || '').trim();
  const targetStatus = (formData.get('status') as string || '').trim();
  if (!rawRefs || !ALLOWED_ORDER_STATUSES.has(targetStatus.toUpperCase())) return;

  const refs = rawRefs.split(',').map((r) => r.trim()).filter(Boolean);
  const auth = await requireAdmin();
  if (!auth.ok) return;
  const supabase = auth.supabase;

  const { data: matchingOrders } = await supabase
    .from('orders')
    .select('id, order_reference, total_price, amount_paid, payment_status')
    .in('order_reference', refs);

  if (!matchingOrders || matchingOrders.length === 0) return;

  for (const ord of matchingOrders) {
    if (targetStatus === 'READY FOR PICKUP' || targetStatus === 'READY' || targetStatus === 'COMPLETED') {
      const balance = Number(ord.total_price) - Number(ord.amount_paid);
      const isPaid = ord.payment_status === '100%_FULLY_PAID' || balance <= 0;
      if (!isPaid) continue;
    }

    await supabase
      .from('orders')
      .update({ status: targetStatus, updated_at: new Date().toISOString() })
      .eq('id', ord.id);
  }

  revalidatePath('/admin/orders');
  revalidatePath('/staff/branch-floor');
  revalidatePath('/admin');
  revalidatePath('/track');
}

export async function confirmFullPaymentAction(orderId: string) {
  if (!orderId) {
    return { success: false, error: 'Order reference is required.' };
  }

  const auth = await requireAdmin();
  if (!auth.ok) {
    return { success: false, error: auth.error };
  }
  const supabase = auth.supabase;

  const baseQuery = supabase.from('orders').select('id, total_price');
  const { data: order, error: fetchError } = await (isUuid(orderId)
    ? baseQuery.eq('id', orderId)
    : baseQuery.eq('order_reference', orderId)
  ).single();

  if (fetchError || !order) {
    return { success: false, error: 'Order not found.' };
  }

  const { error: updateError } = await supabase
    .from('orders')
    .update({
      amount_paid: order.total_price,
      payment_status: '100%_FULLY_PAID',
      updated_at: new Date().toISOString(),
    })
    .eq('id', order.id);

  if (updateError) {
    return { success: false, error: updateError.message };
  }

  revalidatePath('/admin/orders');
  revalidatePath('/admin');
  revalidatePath('/track');
  return { success: true };
}

// 5. Send or Revise Custom Design Quote (Additive: Sewing + Fabric + Custom Design Quote)
export async function sendCustomQuoteAction(
  orderId: string,
  quotedDesignPrice: number,
  note?: string
): Promise<{ success: boolean; error?: string; combinedTotal?: number; baseCharges?: number }> {
  if (!orderId || !Number.isFinite(quotedDesignPrice) || quotedDesignPrice <= 0) {
    return { success: false, error: 'Please enter a valid custom design quote greater than ₦0.' };
  }

  const auth = await requireAdmin();
  if (!auth.ok) {
    return { success: false, error: auth.error };
  }
  const supabase = auth.supabase;
  const { data: order, error: fetchErr } = await supabase
    .from('orders')
    .select('id, sewing_style_id, sewing_charge_at_order, sewing_fee, fabric_amount_ngn, negotiation_thread')
    .eq('id', orderId)
    .single();

  if (fetchErr || !order) {
    return { success: false, error: 'Custom order not found.' };
  }

  let sewingBase = Number(order.sewing_charge_at_order ?? order.sewing_fee ?? 0);
  if (sewingBase <= 0 && order.sewing_style_id) {
    const { data: styleRow } = await supabase
      .from('sewing_styles')
      .select('sewing_charge, base_price')
      .eq('id', order.sewing_style_id)
      .maybeSingle();
    if (styleRow) {
      sewingBase = Number(styleRow.sewing_charge ?? styleRow.base_price ?? 0);
    }
  }

  const fabricBase = Number(order.fabric_amount_ngn ?? 0);
  const baseCharges = sewingBase + fabricBase;
  const combinedTotal = baseCharges + Math.round(quotedDesignPrice);

  const existingThread = Array.isArray(order.negotiation_thread) ? order.negotiation_thread : [];
  const breakdownParts = [
    `Custom Design: ₦${Math.round(quotedDesignPrice).toLocaleString()}`,
    sewingBase > 0 ? `Sewing: ₦${sewingBase.toLocaleString()}` : null,
    fabricBase > 0 ? `Fabric: ₦${fabricBase.toLocaleString()}` : null,
  ].filter(Boolean);

  const defaultSummary = `Custom design quoted at ₦${Math.round(quotedDesignPrice).toLocaleString()} (${breakdownParts.join(' + ')}) → Combined Total: ₦${combinedTotal.toLocaleString()}.`;

  const newEntry = {
    id: crypto.randomUUID(),
    sender: 'admin',
    action: 'quote_sent',
    amount: Math.round(quotedDesignPrice),
    combined_total: combinedTotal,
    message: (note || '').trim() ? `${(note || '').trim()} — ${defaultSummary}` : defaultSummary,
    created_at: new Date().toISOString(),
  };

  const { data: updatedRow, error: updateErr } = await supabase
    .from('orders')
    .update({
      sewing_charge_at_order: sewingBase,
      sewing_fee: sewingBase,
      design_price_at_order: Math.round(quotedDesignPrice),
      embroidery_fee: Math.round(quotedDesignPrice),
      total_price: combinedTotal,
      total_price_at_order: combinedTotal,
      status: 'QUOTE_SENT',
      quote_status: 'QUOTE_SENT',
      negotiation_thread: [...existingThread, newEntry],
      updated_at: new Date().toISOString(),
    })
    .eq('id', order.id)
    .select('id')
    .maybeSingle();

  if (updateErr) {
    return { success: false, error: updateErr.message };
  }
  if (!updatedRow) {
    return { success: false, error: 'Database RLS blocked updating this order. Ensure the Admin UPDATE policy is active.' };
  }

  revalidatePath('/admin/orders');
  revalidatePath('/admin/support');
  const parties = await resolveOrderPartyUserIds(order.id);
  if (parties.customerUserId) {
    await sendAppNotification({
      userId: parties.customerUserId,
      eventType: 'negotiation_reply',
      title: 'Custom Design Quote Received',
      body: `Atelier quoted ₦${Math.round(quotedDesignPrice).toLocaleString()} (Total: ₦${combinedTotal.toLocaleString()}) for #${parties.orderRef}.`,
      actionUrl: `/track?ref=${encodeURIComponent(parties.orderRef)}`,
    });
  }

  revalidatePath('/track');
  return { success: true, combinedTotal, baseCharges };
}


export async function acceptCustomerCounterOfferAction(
  orderId: string,
  acceptedDesignPrice: number,
  note?: string
) {
  try {
    const auth = await requireAdmin();
    if (!auth.ok) {
      return { success: false, error: auth.error };
    }
    const supabase = auth.supabase;

    const cleanPrice = Math.round(Number(acceptedDesignPrice) || 0);
    if (!orderId || cleanPrice <= 0) {
      return { success: false, error: 'Invalid customer offer amount.' };
    }

    const { data: existing, error: fetchErr } = await supabase
      .from('orders')
      .select('id, sewing_style_id, sewing_charge_at_order, sewing_fee, fabric_amount_ngn, negotiation_thread')
      .eq('id', orderId)
      .maybeSingle();

    if (fetchErr || !existing) {
      return { success: false, error: 'Negotiation order not found.' };
    }

    let sewingCharge = Number(existing.sewing_charge_at_order ?? existing.sewing_fee ?? 0);
    if (sewingCharge <= 0 && existing.sewing_style_id) {
      const { data: styleRow } = await supabase
        .from('sewing_styles')
        .select('sewing_charge, base_price')
        .eq('id', existing.sewing_style_id)
        .maybeSingle();
      if (styleRow) {
        sewingCharge = Number(styleRow.sewing_charge ?? styleRow.base_price ?? 0);
      }
    }
    const fabricCharge = Number(existing.fabric_amount_ngn ?? 0);
    const combinedTotal = sewingCharge + fabricCharge + cleanPrice;

    const prevThread = Array.isArray(existing.negotiation_thread) ? existing.negotiation_thread : [];
    const nextThread = [
      ...prevThread,
      {
        id: crypto.randomUUID(),
        sender: 'admin',
        action: 'quote_accepted',
        amount: cleanPrice,
        message:
          (note || '').trim() ||
          `Accepted customer's design offer of ₦${cleanPrice.toLocaleString()} (Combined Total: ₦${combinedTotal.toLocaleString()}). Ready for 80% deposit.`,
        created_at: new Date().toISOString(),
      },
    ];

    const { error: updateErr } = await supabase
      .from('orders')
      .update({
        sewing_charge_at_order: sewingCharge,
        sewing_fee: sewingCharge,
        design_price_at_order: cleanPrice,
        embroidery_fee: cleanPrice,
        total_price_at_order: combinedTotal,
        total_price: combinedTotal,
        status: 'QUOTE_ACCEPTED',
        quote_status: 'ACCEPTED',
        negotiation_thread: nextThread,
        updated_at: new Date().toISOString(),
      })
      .eq('id', orderId);

    if (updateErr) {
      return { success: false, error: updateErr.message };
    }

    await notifyNegotiationAcceptedToBothParties({
      orderIdOrRef: orderId,
      agreedDesignPrice: cleanPrice,
      combinedTotal,
    });

    revalidatePath('/admin/orders');
    revalidatePath('/admin/support');
    revalidatePath('/track');
    return { success: true, combinedTotal };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to accept customer offer.' };
  }
}
