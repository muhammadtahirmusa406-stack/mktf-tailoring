'use server';

import { createClient } from '@/utils/supabase-server';
import { revalidatePath } from 'next/cache';
import { initiateDealerTransfer } from '@/lib/paystack';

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

    const supabase = await createClient();

    // 1. Fetch current order details
    const { data: order, error: orderErr } = await supabase
      .from('orders')
      .select('id, order_reference, total_price, amount_paid, payment_status, child_shop_id')
      .or(`id.eq.${orderId},order_reference.eq.${orderId}`)
      .single();

    if (orderErr || !order) {
      return { success: false, error: 'Order not found in workshop records' };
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
    revalidatePath('/track');

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message || 'Server error' };
  }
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

    const supabase = await createClient();
    const { data: order, error: orderErr } = await supabase
      .from('orders')
      .select(
        'id, order_reference, vendor_id, fabric_amount_ngn, payment_status, fabric_handover_pin, fabric_handover_token, fabric_handover_status, dealer_payout_status'
      )
      .or(`id.eq.${orderId},order_reference.eq.${orderId}`)
      .single();

    if (orderErr || !order) {
      return { success: false, error: 'Order not found.' };
    }

    if (order.payment_status !== 'paid') {
      return { success: false, error: 'Customer payment has not been verified yet.' };
    }

    if (order.fabric_handover_status === 'confirmed') {
      return { success: true, payoutTriggered: false, message: 'Fabric handover was already confirmed.' };
    }

    const pinMatches = Boolean(order.fabric_handover_pin) && order.fabric_handover_pin === submittedPin;
    const tokenMatches = Boolean(order.fabric_handover_token) && order.fabric_handover_token === submittedToken;

    if (!pinMatches && !tokenMatches) {
      return { success: false, error: 'Invalid Handover PIN or QR code. Please check the dealer tag.' };
    }

    // 1. Mark fabric received & move order to CUTTING
    const { error: updateErr } = await supabase
      .from('orders')
      .update({
        fabric_handover_status: 'confirmed',
        fabric_handover_confirmed_at: new Date().toISOString(),
        status: 'CUTTING',
      })
      .eq('id', order.id);

    if (updateErr) {
      return { success: false, error: updateErr.message };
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
        try {
          await initiateDealerTransfer({
            amountNgn: fabricAmount,
            recipientCode: vendor.paystack_recipient_code,
            reference: payoutRef,
            reason: `MKTF Fabric Payout for Order ${order.order_reference || order.id.slice(0, 8)}`,
          });

          await supabase
            .from('orders')
            .update({
              dealer_payout_status: 'processing',
              dealer_payout_reference: payoutRef,
            })
            .eq('id', order.id);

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

    revalidatePath('/shop/dashboard');
    revalidatePath('/vendor/dashboard');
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