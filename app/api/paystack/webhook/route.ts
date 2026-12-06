import { NextResponse } from 'next/server';
import { createClient as createSupabaseAdmin } from '@supabase/supabase-js';
import { verifyPaystackWebhookSignature, generateHandoverCredentials } from '@/lib/paystack';

function getServiceSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !serviceKey) {
    throw new Error('Missing Supabase environment variables for webhook.');
  }
  return createSupabaseAdmin(url, serviceKey, { auth: { persistSession: false } });
}

export async function POST(request: Request) {
  try {
    const rawBody = await request.text();
    const signature = request.headers.get('x-paystack-signature');

    if (!verifyPaystackWebhookSignature(rawBody, signature)) {
      return NextResponse.json({ error: 'Invalid Paystack signature.' }, { status: 401 });
    }

    const event = JSON.parse(rawBody);
    const supabase = getServiceSupabase();

    if (event.event === 'charge.success') {
      const data = event.data;
      const reference = data?.reference;
      const amountNgn = Number(data?.amount || 0) / 100;

      if (reference) {
        const { data: order } = await supabase
          .from('orders')
          .select('id, vendor_id, fabric_handover_pin, fabric_amount_ngn')
          .eq('paystack_reference', reference)
          .maybeSingle();

        if (order) {
          const hasDealerFabric = Boolean(order.vendor_id) && Number(order.fabric_amount_ngn || 0) > 0;
          const creds = hasDealerFabric && !order.fabric_handover_pin ? generateHandoverCredentials() : null;

          await supabase
            .from('orders')
            .update({
              payment_status: 'paid',
              amount_paid: amountNgn,
              ...(creds
                ? {
                    fabric_handover_pin: creds.pin,
                    fabric_handover_token: creds.token,
                    fabric_handover_status: 'pending',
                    dealer_payout_status: 'pending',
                  }
                : !hasDealerFabric
                ? {
                    fabric_handover_status: 'not_required',
                    dealer_payout_status: 'not_applicable',
                  }
                : {}),
            })
            .eq('id', order.id);
        }
      }
    } else if (event.event === 'transfer.success') {
      const ref = event.data?.reference;
      if (ref) {
        await supabase
          .from('orders')
          .update({
            dealer_payout_status: 'paid',
            dealer_payout_paid_at: new Date().toISOString(),
          })
          .eq('dealer_payout_reference', ref);
      }
    } else if (event.event === 'transfer.failed' || event.event === 'transfer.reversed') {
      const ref = event.data?.reference;
      if (ref) {
        await supabase
          .from('orders')
          .update({ dealer_payout_status: 'failed' })
          .eq('dealer_payout_reference', ref);
      }
    }

    return NextResponse.json({ received: true });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Webhook processing failed.' }, { status: 500 });
  }
}