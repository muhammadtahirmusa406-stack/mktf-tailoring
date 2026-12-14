import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import VendorShellClient from './vendor-shell-client';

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

  const isDesignCreator = vendor.partner_type === 'design_creator';

  const { data: items } = await supabase
    .from('marketplace_items')
    .select('id, item_code, title, category, price_ngn, unit_label, image_url, description, is_available')
    .eq('vendor_id', vendor.id)
    .order('created_at', { ascending: false });

  const itemList = items || [];
  const itemById = new Map(itemList.map((i) => [i.id, i]));
  const itemByCode = new Map(
    itemList.map((i) => [(i.item_code || '').toLowerCase(), i])
  );

  let rawOrders: any[] = [];
  if (!isDesignCreator) {
    const { data } = await supabase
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
      .order('created_at', { ascending: false });
    rawOrders = data || [];
  } else if (itemList.length > 0) {
    const codes = itemList.map((i) => i.item_code).filter(Boolean);
    const { data } = await supabase
      .from('orders')
      .select(`
        id,
        order_reference,
        status,
        sewing_style_name_at_order,
        design_reference_at_order,
        design_price_at_order,
        embroidery_fee,
        customer_measurements,
        is_custom_design,
        amount_paid,
        payment_status,
        dealer_payout_status,
        created_at
      `)
      .neq('payment_status', 'cancelled')
      .order('created_at', { ascending: false })
      .limit(250);

    const codeSet = new Set(codes.map((c) => c.toLowerCase()));
    rawOrders = (data || []).filter((ord: any) => {
      const meas = ord.customer_measurements || {};
      const refCode = String(
        meas.design_code || ord.design_reference_at_order || ''
      ).toLowerCase();
      return (
        (meas.design_item_id && itemById.has(meas.design_item_id)) ||
        (refCode && codeSet.has(refCode))
      );
    });
  }

  const confirmedVendorOrders = rawOrders.filter((ord: any) => {
    if (!ord.is_custom_design) return true;
    return (
      Number(ord.amount_paid || 0) > 0 ||
      ['paid', '100%_FULLY_PAID', '80%_DEPOSIT_PAID', '50%_DEPOSIT_PAID'].includes(ord.payment_status || '')
    );
  });

  const enrichedOrders = confirmedVendorOrders.map((ord: any) => {
    const meas = ord.customer_measurements || {};

    if (isDesignCreator) {
      const refCode = String(meas.design_code || ord.design_reference_at_order || '').toLowerCase();
      const matchedDesign =
        (meas.design_item_id && itemById.get(meas.design_item_id)) ||
        (refCode && itemByCode.get(refCode)) ||
        null;

      const royaltyAmount = Number(
        ord.design_price_at_order ?? ord.embroidery_fee ?? matchedDesign?.price_ngn ?? 0
      );

      return {
        id: ord.id,
        order_reference: ord.order_reference,
        workshop_status: ord.status || 'NEW',
        sewing_style_name_at_order: ord.sewing_style_name_at_order,
        yards_resolved: null,
        recipient_resolved: meas.recipient_category ?? null,
        fabric_amount_ngn: royaltyAmount,
        payment_status: ord.payment_status,
        fabric_handover_pin: null,
        fabric_handover_token: null,
        fabric_handover_status: ['COMPLETED', 'DELIVERED', 'READY FOR PICKUP'].includes(
          String(ord.status || '').toUpperCase()
        )
          ? 'confirmed'
          : 'pending',
        dealer_payout_status: ord.dealer_payout_status,
        created_at: ord.created_at,
        fabric_item: matchedDesign
          ? {
              id: matchedDesign.id,
              item_code: matchedDesign.item_code,
              title: matchedDesign.title,
              category: matchedDesign.category,
              image_url: matchedDesign.image_url,
              price_ngn: matchedDesign.price_ngn,
              description: matchedDesign.description,
            }
          : {
              id: meas.design_item_id || '',
              item_code: meas.design_code || ord.design_reference_at_order || 'DSN',
              title: meas.design_title || 'Catalog Embroidery Design',
              category: '',
              image_url: null,
              price_ngn: royaltyAmount,
              description: null,
            },
      };
    }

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
    <VendorShellClient
      vendor={vendor as any}
      items={itemList as any}
      dispatchOrders={enrichedOrders as any}
    />
  );
}
