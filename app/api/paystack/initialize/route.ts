import { NextResponse } from 'next/server';
import { createClient } from '@/utils/supabase-server';
import { initializePaystackPayment } from '@/lib/paystack';
import { isUuid } from '@/lib/security/auth-guards';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const orderId = String(body.orderId || '').trim();
    const email = String(body.email || '').trim();

    if (!orderId || !email) {
      return NextResponse.json({ error: 'orderId and email are required.' }, { status: 400 });
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    const baseQuery = supabase
      .from('orders')
      .select('id, order_reference, customer_id, total_price, payment_status');
    const { data: order, error } = await (isUuid(orderId)
      ? baseQuery.eq('id', orderId)
      : baseQuery.eq('order_reference', orderId)
    ).single();

    if (error || !order) {
      return NextResponse.json({ error: 'Order not found.' }, { status: 404 });
    }

    if (order.customer_id && (!user || user.id !== order.customer_id)) {
      return NextResponse.json({ error: 'Unauthorized: Order belongs to another account.' }, { status: 403 });
    }

    if (order.payment_status === 'paid' || order.payment_status === '100%_FULLY_PAID') {
      return NextResponse.json({ error: 'Order is already paid.' }, { status: 400 });
    }

    const amountNgn = Number(order.total_price || 0);
    if (amountNgn <= 0) {
      return NextResponse.json({ error: 'Invalid order amount.' }, { status: 400 });
    }

    const reference = `MKTF-${order.order_reference || order.id.slice(0, 8)}-${Date.now()}`;
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';

    const paystack = await initializePaystackPayment({
      email,
      amountNgn,
      reference,
      callbackUrl: `${appUrl}/track?ref=${encodeURIComponent(order.order_reference || order.id)}&paid=1`,
      metadata: {
        order_id: order.id,
        order_reference: order.order_reference,
      },
    });

    await supabase
      .from('orders')
      .update({ paystack_reference: reference })
      .eq('id', order.id);

    return NextResponse.json({
      authorization_url: paystack.authorization_url,
      reference: paystack.reference,
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'Failed to initialize Paystack payment.' },
      { status: 500 }
    );
  }
}