'use server';

import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import { sendBatchNotifications, resolveOrderPartyUserIds, notifyNegotiationAcceptedToBothParties } from '@/lib/notifications/send-notification';
import { validateImageUpload } from '@/lib/security/file-upload';

export async function settleBalanceWithReceiptAction(formData: FormData) {
  try {
    const supabase = await createClient();
    const orderId = formData.get('orderId') as string;
    const file = formData.get('receiptFile') as File | null;
    const verificationDataJson = formData.get('verificationData') as string;

    if (!orderId) {
      return { success: false, error: 'Missing order identifier.' };
    }

    if (!verificationDataJson) {
      return { success: false, error: 'Verification data is required.' };
    }

    const verification = JSON.parse(verificationDataJson);
    const referenceId = String(verification?.referenceId || '').trim();

    if (!referenceId) {
      return { success: false, error: 'Security alert: Receipt must contain a valid Session/Transaction Reference ID.' };
    }

    // -------------------------------------------------------------
    // 7TH SECURITY RULE: DEDUPLICATION & REPLAY DETECTION
    // Check if this referenceId was EVER used in ANY order
    // -------------------------------------------------------------
    const { data: duplicateInitial } = await supabase
      .from('orders')
      .select('id, order_reference')
      .eq('transaction_reference', referenceId)
      .maybeSingle();

    if (duplicateInitial) {
      return {
        success: false,
        error: `Security Replay Block: This receipt (Session ID: ${referenceId}) was already used for order #${duplicateInitial.order_reference}. You cannot reuse the same receipt.`,
      };
    }

    // Check historical settlement JSON logs for duplicate session ID
    const { data: ordersWithVerifications } = await supabase
      .from('orders')
      .select('id, order_reference, payment_verification_data')
      .not('payment_verification_data', 'is', null)
      .limit(200);

    const duplicateHistory = (ordersWithVerifications || []).find((ord: any) => {
      const pvd = ord.payment_verification_data;
      return (
        pvd?.referenceId === referenceId ||
        pvd?.final_settlement?.referenceId === referenceId ||
        pvd?.final_settlement?.extractedData?.referenceId === referenceId
      );
    });

    if (duplicateHistory) {
      return {
        success: false,
        error: `Security Replay Block: This receipt (Session ID: ${referenceId}) has already been recorded on order #${duplicateHistory.order_reference}.`,
      };
    }

    // Fetch the target order
    const { data: order, error: fetchErr } = await supabase
      .from('orders')
      .select('*')
      .eq('id', orderId)
      .single();

    if (fetchErr || !order) {
      return { success: false, error: 'Order not found.' };
    }

    const totalPrice = Number(order.total_price) || 0;
    const currentPaid = Number(order.amount_paid) || 0;
    const remainingBalance = Math.max(0, totalPrice - currentPaid);

    if (remainingBalance <= 0) {
      return { success: false, error: 'This order is already fully paid.' };
    }

    // Verify found amount in OCR matches remaining balance exactly
    const foundAmount = Number(verification.foundAmount) || 0;
    if (Math.abs(foundAmount - remainingBalance) > 0.01) {
      return {
        success: false,
        error: `Amount mismatch: Receipt indicates ₦${foundAmount.toLocaleString()}, but exact remaining balance is ₦${remainingBalance.toLocaleString()}.`,
      };
    }

    // Upload receipt screenshot to Supabase Storage
    let finalReceiptUrl = '';
    if (file && typeof file.arrayBuffer === 'function' && file.size > 0) {
      const imgCheck = validateImageUpload(file, { label: 'Receipt image' });
      if (!imgCheck.ok) {
        return { success: false, error: imgCheck.error };
      }
      const fileName = `final_receipt_${order.order_reference}_${Date.now()}.${imgCheck.ext}`;
      const buffer = Buffer.from(await file.arrayBuffer());

      const { data: uploadData, error: uploadErr } = await supabase.storage
        .from('receipts')
        .upload(fileName, buffer, {
          contentType: imgCheck.contentType,
          upsert: true,
        });

      if (!uploadErr && uploadData) {
        const { data: publicUrlData } = supabase.storage
          .from('receipts')
          .getPublicUrl(uploadData.path);
        finalReceiptUrl = publicUrlData.publicUrl;
      }
    }

    // Debt settlement unlocks progression to READY FOR PICKUP (does not skip to COMPLETED)
    const currentStatus = (order.status || '').toUpperCase().trim();
    const shouldAutoComplete = false;
    const nextStatus = currentStatus === 'SEWING' ? 'READY FOR PICKUP' : order.status;

    // Merge audit verification payload into payment_verification_data
    const updatedVerificationPayload = {
      ...(typeof order.payment_verification_data === 'object' && order.payment_verification_data !== null
        ? order.payment_verification_data
        : { initial: order.payment_verification_data }),
      final_settlement: {
        settled_at: new Date().toISOString(),
        amount_settled: remainingBalance,
        receipt_url: finalReceiptUrl || null,
        referenceId,
        extractedData: verification,
      },
    };

    // Update orders row using existing schema columns
    const { error: updateErr } = await supabase
      .from('orders')
      .update({
        amount_paid: totalPrice,
        payment_choice: '100_PERCENT_FULL',
        payment_status: '100%_FULLY_PAID',
        status: nextStatus,
        payment_verification_data: updatedVerificationPayload,
      })
      .eq('id', orderId);

    if (updateErr) {
      console.error('Balance settlement DB update error:', updateErr);
      return { success: false, error: updateErr.message || 'Failed to update order settlement.' };
    }

    const settleParties = await resolveOrderPartyUserIds(order.id);
    const staffToAlert = Array.from(
      new Set([...settleParties.adminUserIds, ...(settleParties.shopOwnerUserId ? [settleParties.shopOwnerUserId] : [])])
    );
    await sendBatchNotifications(
      staffToAlert.map((uid) => ({
        userId: uid,
        eventType: 'order_update' as const,
        title: 'Customer Settled Balance',
        body: `Order #${order.order_reference} is now 100% fully paid!`,
        actionUrl: '/admin/orders',
      }))
    );

    revalidatePath('/track');
    revalidatePath('/admin/orders');

    return {
      success: true,
      autoCompleted: shouldAutoComplete,
      orderReference: order.order_reference,
    };
  } catch (err: any) {
    console.error('settleBalanceWithReceiptAction error:', err);
    return { success: false, error: err.message || 'Server error while processing balance settlement.' };
  }
}

export async function submitDeliveryPreferenceAction(params: {
  orderReference: string;
  deliveryMethod: 'pickup' | 'delivery';
  deliveryState?: string;
  deliveryLga?: string;
  deliveryAddress?: string;
  deliveryPhone?: string;
  deliveryAltPhone?: string;
  deliveryNotes?: string;
}): Promise<{ success: boolean; error?: string }> {
  try {
    const supabase = await createClient();
    const { error } = await supabase.rpc('submit_order_delivery_preference', {
      p_order_reference: params.orderReference,
      p_delivery_method: params.deliveryMethod,
      p_delivery_state: params.deliveryMethod === 'delivery' ? (params.deliveryState || '').trim() : null,
      p_delivery_lga: params.deliveryMethod === 'delivery' ? (params.deliveryLga || '').trim() : null,
      p_delivery_address: params.deliveryMethod === 'delivery' ? (params.deliveryAddress || '').trim() : null,
      p_delivery_phone: params.deliveryMethod === 'delivery' ? (params.deliveryPhone || '').trim() : null,
      p_delivery_alt_phone: params.deliveryMethod === 'delivery' ? (params.deliveryAltPhone || '').trim() : null,
      p_delivery_notes: params.deliveryMethod === 'delivery' ? (params.deliveryNotes || '').trim() : null,
    });

    if (error) {
      return { success: false, error: error.message };
    }

    revalidatePath('/track');
    revalidatePath('/admin/orders');
    revalidatePath('/shop/dashboard');
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to save delivery preference.' };
  }
}

export async function respondToCustomQuoteAction(params: {
  orderReference: string;
  action: 'counter_offer' | 'accept_quote' | 'message';
  proposedPrice?: number;
  message?: string;
}): Promise<{ success: boolean; error?: string; combinedTotal?: number }> {
  try {
    const supabase = await createClient();

    const { data: existingOrder } = await supabase
      .from('orders')
      .select('id, sewing_style_id, sewing_charge_at_order, sewing_fee, fabric_amount_ngn, design_price_at_order, total_price')
      .ilike('order_reference', params.orderReference.trim())
      .maybeSingle();

    const { error } = await supabase.rpc('customer_respond_to_quote', {
      p_order_reference: params.orderReference,
      p_action: params.action,
      p_proposed_price: params.proposedPrice ?? null,
      p_message: params.message ?? null,
    });

    if (error) {
      return { success: false, error: error.message };
    }

    let combinedTotal: number | undefined = undefined;

    if (existingOrder && params.action === 'accept_quote') {
      let sewingBase = Number(existingOrder.sewing_charge_at_order ?? existingOrder.sewing_fee ?? 0);
      if (sewingBase <= 0 && existingOrder.sewing_style_id) {
        const { data: s } = await supabase
          .from('sewing_styles')
          .select('sewing_charge, base_price')
          .eq('id', existingOrder.sewing_style_id)
          .maybeSingle();
        if (s) sewingBase = Number(s.sewing_charge ?? s.base_price ?? 0);
      }
      const fabricBase = Number(existingOrder.fabric_amount_ngn ?? 0);
      const baseCharges = sewingBase + fabricBase;
      const acceptedDesignAmount = Number(existingOrder.design_price_at_order || 0);
      if (acceptedDesignAmount <= 0) {
        return { success: false, error: 'Cannot accept quote: no atelier quote price is set on this order.' };
      }

      const currentTotal = Number(existingOrder.total_price || 0);
      combinedTotal =
        currentTotal >= baseCharges + acceptedDesignAmount && currentTotal > 0
          ? currentTotal
          : baseCharges + acceptedDesignAmount;

      await supabase
        .from('orders')
        .update({
          sewing_charge_at_order: sewingBase,
          sewing_fee: sewingBase,
          design_price_at_order: acceptedDesignAmount,
          embroidery_fee: acceptedDesignAmount,
          total_price: combinedTotal,
          total_price_at_order: combinedTotal,
          status: 'QUOTE_ACCEPTED',
          quote_status: 'ACCEPTED',
          updated_at: new Date().toISOString(),
        })
        .eq('id', existingOrder.id);
    }

    if (params.action === 'accept_quote' && existingOrder) {
      const acceptedDesignAmount = Number(existingOrder.design_price_at_order || 0);
      if (acceptedDesignAmount <= 0) {
        return { success: false, error: 'Cannot accept quote: no atelier quote price is set on this order.' };
      }
      await notifyNegotiationAcceptedToBothParties({
        orderIdOrRef: existingOrder.id,
        agreedDesignPrice: acceptedDesignAmount,
        combinedTotal: combinedTotal || Number(existingOrder.total_price || 0),
      });
    } else {
      const parties = await resolveOrderPartyUserIds(params.orderReference);
      const staffIds = Array.from(new Set([...parties.adminUserIds, ...(parties.shopOwnerUserId ? [parties.shopOwnerUserId] : [])]));
      await sendBatchNotifications(
        staffIds.map((uid) => ({
          userId: uid,
          eventType: 'negotiation_reply',
          title: params.action === 'counter_offer' ? 'New Customer Counter-Offer' : 'Customer Negotiation Reply',
          body:
            params.action === 'counter_offer' && params.proposedPrice
              ? `Customer countered at ₦${Math.round(params.proposedPrice).toLocaleString()} on #${parties.orderRef}.`
              : `New reply on order #${parties.orderRef}: ${(params.message || '').slice(0, 80)}`,
          actionUrl: '/admin/orders',
        }))
      );
    }

    revalidatePath('/track');
    revalidatePath('/admin/orders');
    return { success: true, combinedTotal };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to submit response.' };
  }
}

export async function payAcceptedCustomQuoteAction(formData: FormData) {
  try {
    const supabase = await createClient();
    const orderId = formData.get('orderId') as string;
    const depositPlan = (formData.get('depositPlan') as string) || '80_PERCENT';
    const file = formData.get('receiptFile') as File | null;
    const verificationDataJson = formData.get('verificationData') as string;

    if (!orderId || !verificationDataJson) {
      return { success: false, error: 'Order ID and verified receipt are required.' };
    }

    const verification = JSON.parse(verificationDataJson);
    const referenceId = String(verification?.referenceId || '').trim();
    if (!referenceId) {
      return { success: false, error: 'Receipt must contain a valid Session/Reference ID.' };
    }

    const { data: dup } = await supabase
      .from('orders')
      .select('id, order_reference')
      .eq('transaction_reference', referenceId)
      .maybeSingle();

    if (dup) {
      return { success: false, error: `Security Replay Block: Receipt ${referenceId} was already used on #${dup.order_reference}.` };
    }

    const { data: order, error: fetchErr } = await supabase
      .from('orders')
      .select('*')
      .eq('id', orderId)
      .single();

    if (fetchErr || !order) {
      return { success: false, error: 'Order not found.' };
    }

    const totalPrice = Number(order.total_price) || 0;
    if (totalPrice <= 0) {
      return { success: false, error: 'Quote amount has not been set yet.' };
    }

    const isFull = depositPlan === '100_PERCENT';
    const expectedAmount = isFull ? totalPrice : Math.round(totalPrice * 0.8);
    const foundAmount = Number(verification.foundAmount) || 0;

    if (Math.abs(foundAmount - expectedAmount) > 0.01) {
      return {
        success: false,
        error: `Amount mismatch: Receipt shows ₦${foundAmount.toLocaleString()}, expected ₦${expectedAmount.toLocaleString()} (${isFull ? '100%' : '80% deposit'}).`,
      };
    }

    let receiptUrl = '';
    if (file && typeof file.arrayBuffer === 'function' && file.size > 0) {
      const imgCheck = validateImageUpload(file, { label: 'Receipt image' });
      if (!imgCheck.ok) {
        return { success: false, error: imgCheck.error };
      }
      const fileName = `custom_deposit_${order.order_reference}_${Date.now()}.${imgCheck.ext}`;
      const buffer = Buffer.from(await file.arrayBuffer());
      const { data: uploadData, error: uploadErr } = await supabase.storage
        .from('receipts')
        .upload(fileName, buffer, { contentType: imgCheck.contentType, upsert: true });

      if (!uploadErr && uploadData) {
        const { data: pub } = supabase.storage.from('receipts').getPublicUrl(uploadData.path);
        receiptUrl = pub.publicUrl;
      }
    }

    const { error: updateErr } = await supabase
      .from('orders')
      .update({
        amount_paid: expectedAmount,
        payment_choice: isFull ? '100_PERCENT_FULL' : '80_PERCENT_DEPOSIT',
        payment_status: isFull ? '100%_FULLY_PAID' : '80%_DEPOSIT_PAID',
        status: 'CUTTING',
        quote_status: 'DEPOSIT_PAID',
        receipt_url: receiptUrl || order.receipt_url,
        transaction_reference: referenceId,
        payment_verification_data: verification,
        updated_at: new Date().toISOString(),
      })
      .eq('id', order.id);

    if (updateErr) {
      return { success: false, error: updateErr.message };
    }

    const depositParties = await resolveOrderPartyUserIds(order.id);
    await sendBatchNotifications([
      ...depositParties.adminUserIds.map((uid) => ({
        userId: uid,
        eventType: 'order_update' as const,
        title: 'Custom Quote Deposit Paid',
        body: `Customer paid deposit for #${order.order_reference}. Order moved to CUTTING!`,
        actionUrl: '/admin/orders',
      })),
      ...(depositParties.vendorUserId
        ? [{
            userId: depositParties.vendorUserId,
            eventType: 'order_update' as const,
            title: 'Order Deposit Verified',
            body: `Deposit received for #${order.order_reference}. Prepare fabric/design dispatch!`,
            actionUrl: '/vendor/dashboard',
          }]
        : []),
    ]);

    revalidatePath('/track');
    revalidatePath('/admin/orders');
    return { success: true, amountPaid: expectedAmount, isFull };
  } catch (err: any) {
    return { success: false, error: err.message || 'Server error processing deposit.' };
  }
}