import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import VendorDashboardClient from './vendor-dashboard-client';
import PayoutDispatchPanel from './payout-dispatch-panel';

export const dynamic = 'force-dynamic';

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

  // Strictly select ONLY non-PII fulfillment & payout fields for the vendor
  const [{ data: items }, { data: rawOrders }] = await Promise.all([
    supabase
      .from('marketplace_items')
      .select('id, item_code, title, category, price_ngn, unit_label, image_url, description, is_available')
      .eq('vendor_id', vendor.id)
      .order('created_at', { ascending: false }),
    supabase
      .from('orders')
      .select(`
        id,
        order_reference,
        sewing_style_name_at_order,
        customer_measurements,
        fabric_amount_ngn,
        is_custom_design,
        amount_paid,
        payment_status,
        fabric_handover_pin,
        fabric_handover_token,
        fabric_handover_status,
        dealer_payout_status,
        created_at
      `)
      .eq('vendor_id', vendor.id)
      .neq('payment_status', 'cancelled')
      .order('created_at', { ascending: false }),
  ]);

  const itemList = items || [];
  const itemById = new Map(itemList.map((i) => [i.id, i]));
  const itemByCode = new Map(
    itemList.map((i) => [(i.item_code || '').toLowerCase(), i])
  );

  const confirmedVendorOrders = (rawOrders || []).filter((ord: any) => {
    if (!ord.is_custom_design) return true;
    return Number(ord.amount_paid || 0) > 0 || ['paid', '100%_FULLY_PAID', '80%_DEPOSIT_PAID', '50%_DEPOSIT_PAID'].includes(ord.payment_status || '');
  });
  const enrichedOrders = confirmedVendorOrders.map((ord: any) => {
    const meas = ord.customer_measurements || {};
    const matchedItem =
      (meas.fabric_item_id && itemById.get(meas.fabric_item_id)) ||
      (meas.fabric_code && itemByCode.get(String(meas.fabric_code).toLowerCase())) ||
      null;

    return {
      id: ord.id,
      order_reference: ord.order_reference,
      sewing_style_name_at_order: ord.sewing_style_name_at_order,
      yards_resolved: meas.yards_ordered ?? null,
      recipient_resolved: meas.recipient_category ?? null,
      fabric_amount_ngn: ord.fabric_amount_ngn,
      payment_status: ord.payment_status,
      fabric_handover_pin: ord.fabric_handover_pin,
      fabric_handover_token: ord.fabric_handover_token,
      fabric_handover_status: ord.fabric_handover_status,
      dealer_payout_status: ord.dealer_payout_status,
      created_at: ord.created_at,
      fabric_item: matchedItem
        ? {
            id: matchedItem.id,
            item_code: matchedItem.item_code,
            title: matchedItem.title,
            category: matchedItem.category,
            image_url: matchedItem.image_url,
            price_ngn: matchedItem.price_ngn,
          }
        : meas.fabric_code || meas.fabric_title
        ? {
            id: meas.fabric_item_id || '',
            item_code: meas.fabric_code || 'FAB',
            title: meas.fabric_title || 'Selected Fabric',
            category: '',
            image_url: null,
            price_ngn: null,
          }
        : null,
    };
  });

  return (
    <div className="min-h-screen bg-[#121212] text-white">
      <div className="max-w-6xl mx-auto px-4 md:px-8 pt-6">
        <PayoutDispatchPanel
          vendor={vendor as any}
          dispatchOrders={enrichedOrders as any}
        />
      </div>
      <VendorDashboardClient vendor={vendor as any} items={itemList as any} />
    </div>
  );
}
