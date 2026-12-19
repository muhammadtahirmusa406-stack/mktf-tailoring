'use server';

import { revalidatePath } from 'next/cache';
import { initiateDealerTransfer } from '@/lib/paystack';
import { isUuid, requireStaff } from '@/lib/security/auth-guards';
import { timingSafeStringEqual } from '@/lib/security/safe-redirect';
import { sendAppNotification, sendBatchNotifications, resolveOrderPartyUserIds } from '@/lib/notifications/send-notification';

export async function updateShopOrderStatusAction(
  orderIdOrFormData: string | FormData,
  statusArg?: string
): Promise<{ success: boolean; error?: string }> {
  try {
    let orderId = '';
    let nextStatus = '';

    if (typeof orderIdOrFormData === 'string') {
      orderId = orderIdOrFormData.trim();
      nextStatus = (statusArg || '').trim();
    } else {
      orderId = (orderIdOrFormData.get('orderId') as string || orderIdOrFormData.get('orderRef') as string || '').trim();
      nextStatus = (orderIdOrFormData.get('status') as string || '').trim();
    }

    if (!orderId || !nextStatus) {
      return { success: false, error: 'Order ID and status are required' };
    }

    const auth = await requireStaff();
    if (!auth.ok) {
      return { success: false, error: auth.error };
    }
    const supabase = auth.supabase;

    // 1. Fetch current order details safely
    const baseQuery = supabase
      .from('orders')
      .select('id, order_reference, total_price, amount_paid, payment_status, child_shop_id');
    const { data: order, error: orderErr } = await (isUuid(orderId)
      ? baseQuery.eq('id', orderId)
      : baseQuery.eq('order_reference', orderId)
    ).single();

    if (orderErr || !order) {
      return { success: false, error: 'Order not found in workshop records' };
    }

    if (!auth.isAdmin && order.child_shop_id !== auth.shopId) {
      return { success: false, error: 'Unauthorized: Order is not assigned to your branch.' };
    }

    // 2. Financial gate check before Ready for Pickup / Handover
    const normalizedStatus = nextStatus.trim().toUpperCase();
    if (
      normalizedStatus === 'READY FOR PICKUP' ||
      normalizedStatus === 'READY' ||
      normalizedStatus === 'COMPLETED' ||
      normalizedStatus === 'DELIVERED'
    ) {
      const balance = Number(order.total_price) - Number(order.amount_paid);
      const isPaid = order.payment_status === '100%_FULLY_PAID' || balance <= 0;

      if (!isPaid) {
        return {
          success: false,
          error: `Gate locked: Outstanding balance of ₦${balance.toLocaleString()} must be settled before Ready for Pickup.`
        };
      }
    }

    // 3. Update status
    const { error: updateErr } = await supabase
      .from('orders')
      .update({
        status: nextStatus,
        updated_at: new Date().toISOString()
      })
      .eq('id', order.id);

    if (updateErr) {
      return { success: false, error: updateErr.message };
    }

    revalidatePath('/shop/dashboard');
    revalidatePath('/staff/branch-floor');
    revalidatePath('/admin/orders');
    revalidatePath('/admin');
    const parties = await resolveOrderPartyUserIds(order.id);
    if (parties.customerUserId) {
      await sendAppNotification({
        userId: parties.customerUserId,
        eventType: 'order_update',
        title: 'Workshop Update',
        body: `Your order #${parties.orderRef} is now ${nextStatus}.`,
        actionUrl: `/track?ref=${encodeURIComponent(parties.orderRef)}`,
      });
    }

    revalidatePath('/track');

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message || 'Server error' };
  }
}

function calculateVendorNetPayout(grossAmountNgn: number, rawRate = Number(process.env.MKTF_VENDOR_COMMISSION_RATE ?? 0.05)) {
  const commissionRate = Number.isFinite(rawRate) ? Math.min(0.5, Math.max(0, rawRate)) : 0.05;
  const gross = Math.max(0, Math.round(grossAmountNgn));
  const commission = Math.round(gross * commissionRate);
  const transferFee = gross <= 5000 ? 10 : gross <= 50000 ? 25 : 50;
  const netPayout = Math.max(0, gross - commission - transferFee);
  return { gross, commission, transferFee, netPayout };
}

export async function confirmFabricHandoverAction(params: {
  orderId: string;
  pinOrQrPayload: string;
}): Promise<{
  success: boolean;
  payoutTriggered?: boolean;
  message?: string;
  error?: string;
}> {
  try {
    const orderId = params.orderId.trim();
    const rawInput = params.pinOrQrPayload.trim();
    if (!orderId || !rawInput) {
      return { success: false, error: 'Order ID and Handover PIN or QR code are required.' };
    }

    // Support either raw 4-digit PIN, raw token, or scanned QR JSON payload
    let submittedPin = rawInput;
    let submittedToken = rawInput;
    if (rawInput.startsWith('{')) {
      try {
        const parsed = JSON.parse(rawInput);
        if (parsed.pin) submittedPin = String(parsed.pin).trim();
        if (parsed.token) submittedToken = String(parsed.token).trim();
      } catch {
        // Fallback to raw string match
      }
    }

    const auth = await requireStaff();
    if (!auth.ok) {
      return { success: false, error: auth.error };
    }
    const supabase = auth.supabase;

    const baseQuery = supabase
      .from('orders')
      .select(
        'id, order_reference, child_shop_id, vendor_id, fabric_amount_ngn, payment_status, fabric_handover_pin, fabric_handover_token, fabric_handover_status, dealer_payout_status'
      );
    const { data: order, error: orderErr } = await (isUuid(orderId)
      ? baseQuery.eq('id', orderId)
      : baseQuery.eq('order_reference', orderId)
    ).single();

    if (orderErr || !order) {
      return { success: false, error: 'Order not found.' };
    }

    if (!auth.isAdmin && order.child_shop_id !== auth.shopId) {
      return { success: false, error: 'Unauthorized: Order is not assigned to your branch.' };
    }

    if (!['paid', '100%_FULLY_PAID', '80%_DEPOSIT_PAID', '50%_DEPOSIT_PAID'].includes(order.payment_status)) {
      return { success: false, error: 'Customer payment has not been verified yet.' };
    }

    if (order.fabric_handover_status === 'confirmed') {
      return { success: true, payoutTriggered: false, message: 'Fabric handover was already confirmed.' };
    }

    const pinMatches =
      Boolean(order.fabric_handover_pin) &&
      timingSafeStringEqual(String(order.fabric_handover_pin), submittedPin);
    const tokenMatches =
      Boolean(order.fabric_handover_token) &&
      timingSafeStringEqual(String(order.fabric_handover_token), submittedToken);

    if (!pinMatches && !tokenMatches) {
      return { success: false, error: 'Invalid Handover PIN or QR code. Please check the dealer tag.' };
    }

    // 1. Atomically mark fabric received & move order to CUTTING
    const { data: claimedHandover, error: updateErr } = await supabase
      .from('orders')
      .update({
        fabric_handover_status: 'confirmed',
        fabric_handover_confirmed_at: new Date().toISOString(),
        status: 'CUTTING',
      })
      .eq('id', order.id)
      .eq('fabric_handover_status', 'pending')
      .select('id')
      .maybeSingle();

    if (updateErr) {
      return { success: false, error: updateErr.message };
    }
    if (!claimedHandover) {
      return { success: true, payoutTriggered: false, message: 'Fabric handover was already confirmed.' };
    }

    // 2. Trigger automated Paystack Transfer if dealer uses instant payout
    let payoutTriggered = false;
    const fabricAmount = Number(order.fabric_amount_ngn || 0);

    if (order.vendor_id && fabricAmount > 0 && order.dealer_payout_status !== 'paid') {
      const { data: vendor } = await supabase
        .from('vendor_partners')
        .select('id, business_name, paystack_recipient_code, payout_mode')
        .eq('id', order.vendor_id)
        .maybeSingle();

      if (vendor?.paystack_recipient_code && vendor.payout_mode !== 'daily_batch') {
        const payoutRef = `PAYOUT-${order.order_reference || order.id.slice(0, 8)}-${Date.now()}`;
        const { data: claimedPayout } = await supabase
          .from('orders')
          .update({
            dealer_payout_status: 'processing',
            dealer_payout_reference: payoutRef,
          })
          .eq('id', order.id)
          .in('dealer_payout_status', ['pending', 'failed'])
          .select('id')
          .maybeSingle();

        if (claimedPayout) {
          try {
            const { gross, commission, transferFee, netPayout } = calculateVendorNetPayout(fabricAmount);
            if (netPayout <= 0) {
              throw new Error(`Net payout is ₦0 after commission (₦${commission}) and transfer fee (₦${transferFee}).`);
            }
            await initiateDealerTransfer({
              amountNgn: netPayout,
              recipientCode: vendor.paystack_recipient_code,
              reference: payoutRef,
              reason: `MKTF Fabric Payout #${order.order_reference || order.id.slice(0, 8)} (Gross ₦${gross}, Fee ₦${commission + transferFee})`,
            });

            payoutTriggered = true;
          } catch (transferErr: any) {
            await supabase
              .from('orders')
              .update({ dealer_payout_status: 'failed' })
              .eq('id', order.id);

            revalidatePath('/shop/dashboard');
            revalidatePath('/vendor/dashboard');
            return {
              success: true,
              payoutTriggered: false,
              message: `Fabric handover confirmed, but auto-payout failed: ${transferErr?.message || 'Paystack error'}. Admin can retry.`,
            };
          }
        }
      }
    }

    revalidatePath('/shop/dashboard');
    revalidatePath('/vendor/dashboard');
    const parties = await resolveOrderPartyUserIds(order.id);
    const handoverNotes = [
      ...(parties.customerUserId
        ? [{
            userId: parties.customerUserId,
            eventType: 'handover_ready' as const,
            title: 'Fabric Received — Cutting Started',
            body: `Your fabric for #${parties.orderRef} arrived at the workshop and is now in CUTTING.`,
            actionUrl: `/track?ref=${encodeURIComponent(parties.orderRef)}`,
          }]
        : []),
      ...(parties.vendorUserId
        ? [{
            userId: parties.vendorUserId,
            eventType: 'handover_ready' as const,
            title: payoutTriggered ? 'Fabric Handover Confirmed — Payout Released!' : 'Fabric Handover Confirmed by Workshop',
            body: payoutTriggered
              ? `Branch confirmed fabric receipt for #${parties.orderRef} and released your automatic payout!`
              : `Branch confirmed fabric receipt for #${parties.orderRef}.`,
            actionUrl: '/vendor/dashboard',
          }]
        : []),
      ...parties.adminUserIds.map((uid) => ({
        userId: uid,
        eventType: 'handover_ready' as const,
        title: 'Branch Fabric Handover Confirmed',
        body: `Order #${parties.orderRef} fabric verified & moved to CUTTING.`,
        actionUrl: '/admin/orders',
      })),
    ];
    await sendBatchNotifications(handoverNotes);

    revalidatePath('/admin/orders');

    return {
      success: true,
      payoutTriggered,
      message: payoutTriggered
        ? 'Fabric handover confirmed! Dealer payout has been released automatically.'
        : 'Fabric handover confirmed! Order moved to CUTTING.',
    };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to confirm fabric handover.' };
  }
}