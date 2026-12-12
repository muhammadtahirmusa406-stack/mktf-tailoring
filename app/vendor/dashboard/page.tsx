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
        customer_name,
        customer_phone,
        sewing_style_name_at_order,
        yards,
        recipient_category,
        customer_measurements,
        fabric_amount_ngn,
        payment_status,
        fabric_handover_pin,
        fabric_handover_token,
        fabric_handover_status,
        dealer_payout_status,
        child_shop_id,
        created_at,
        child_shops:child_shop_id (
          id,
          name,
          location,
          phone
        )
      `)
      .eq('vendor_id', vendor.id)
      .in('payment_status', ['paid', '100%_FULLY_PAID', '50%_DEPOSIT_PAID'])
      .order('created_at', { ascending: false }),
  ]);

  const itemList = items || [];
  const itemById = new Map(itemList.map((i) => [i.id, i]));
  const itemByCode = new Map(
    itemList.map((i) => [(i.item_code || '').toLowerCase(), i])
  );

  const enrichedOrders = (rawOrders || []).map((ord: any) => {
    const meas = ord.customer_measurements || {};
    const matchedItem =
      (meas.fabric_item_id && itemById.get(meas.fabric_item_id)) ||
      (meas.fabric_code && itemByCode.get(String(meas.fabric_code).toLowerCase())) ||
      null;

    const shop = Array.isArray(ord.child_shops) ? ord.child_shops[0] : ord.child_shops;

    return {
      ...ord,
      yards_resolved: ord.yards ?? meas.yards_ordered ?? null,
      recipient_resolved: ord.recipient_category ?? meas.recipient_category ?? null,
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
      destination_shop: shop
        ? {
            id: shop.id,
            name: shop.name,
            location: shop.location,
            phone: shop.phone,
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
