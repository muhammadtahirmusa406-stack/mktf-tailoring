import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import VendorDashboardClient from './vendor-dashboard-client';
import PayoutDispatchPanel from './payout-dispatch-panel';

export default async function VendorDashboardPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login?next=/vendor/dashboard');
  }

  const { data: vendor } = await supabase
    .from('vendor_partners')
    .select(
      'id, business_name, partner_type, status, location, logo_url, bank_name, bank_code, account_number, account_name, paystack_recipient_code, payout_mode'
    )
    .eq('owner_profile_id', user.id)
    .maybeSingle();

  if (!vendor) {
    redirect('/vendor/apply');
  }

  const [{ data: items }, { data: dispatchOrders }] = await Promise.all([
    supabase
      .from('marketplace_items')
      .select('id, item_code, title, category, price_ngn, unit_label, image_url, description, is_available')
      .eq('vendor_id', vendor.id)
      .order('created_at', { ascending: false }),
    supabase
      .from('orders')
      .select(
        'id, order_reference, customer_name, fabric_amount_ngn, payment_status, fabric_handover_pin, fabric_handover_token, fabric_handover_status, dealer_payout_status, design_notes, created_at'
      )
      .eq('vendor_id', vendor.id)
      .in('payment_status', ['paid', '100%_FULLY_PAID', '50%_DEPOSIT_PAID'])
      .order('created_at', { ascending: false }),
  ]);

  return (
    <div>
      <div style={{ maxWidth: '1200px', margin: '0 auto', padding: '20px 20px 0' }}>
        <PayoutDispatchPanel
          vendor={vendor as any}
          dispatchOrders={(dispatchOrders || []) as any}
        />
      </div>
      <VendorDashboardClient vendor={vendor as any} items={(items || []) as any} />
    </div>
  );
}