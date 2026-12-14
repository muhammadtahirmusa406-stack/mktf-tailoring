import { createClient } from '@/utils/supabase-server';
import SupportInboxClient from './support-inbox-client';

export const dynamic = 'force-dynamic';

export default async function AdminSupportPage() {
  const supabase = await createClient();

  const [{ data: inquiries }, { data: customOrders }, { data: styles }] = await Promise.all([
    supabase
      .from('support_inquiries')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100),
    supabase
      .from('orders')
      .select('*')
      .eq('is_custom_design', true)
      .order('created_at', { ascending: false })
      .limit(100),
    supabase
      .from('sewing_styles')
      .select('id, name, sewing_charge, base_price'),
  ]);

  const stylePriceById = new Map<string, number>();
  const stylePriceByName = new Map<string, number>();
  for (const st of styles || []) {
    const charge = Number(st.sewing_charge ?? st.base_price ?? 0);
    if (st.id) stylePriceById.set(String(st.id), charge);
    if (st.name) stylePriceByName.set(String(st.name).trim().toLowerCase(), charge);
  }

  // Separate active unpaid negotiations from already-converted paid orders and ensure Sewing Base is always populated
  const allCustom = customOrders || [];
  const activeNegotiations = allCustom
    .filter(
      (o: any) =>
        Number(o.amount_paid || 0) <= 0 &&
        !['paid', '100%_FULLY_PAID', '80%_DEPOSIT_PAID', '50%_DEPOSIT_PAID'].includes(o.payment_status || '')
    )
    .map((o: any) => {
      let sewingBase = Number(o.sewing_charge_at_order ?? o.sewing_fee ?? 0);
      if (sewingBase <= 0) {
        sewingBase =
          (o.sewing_style_id ? stylePriceById.get(String(o.sewing_style_id)) : undefined) ??
          (o.sewing_style_name_at_order
            ? stylePriceByName.get(String(o.sewing_style_name_at_order).trim().toLowerCase())
            : undefined) ??
          0;
      }
      const fabricBase = Number(o.fabric_amount_ngn ?? 0);
      let designCharge = Number(o.design_price_at_order ?? o.embroidery_fee ?? 0);
      const thread = Array.isArray(o.negotiation_thread) ? o.negotiation_thread : [];
      if (designCharge <= 0 && thread.length > 0) {
        const lastPriced = [...thread].reverse().find((m: any) => Number(m.amount) > 0);
        if (lastPriced) designCharge = Number(lastPriced.amount);
      }
      const expectedCombined =
        designCharge > 0 ? sewingBase + fabricBase + designCharge : Number(o.total_price ?? 0);

      return {
        ...o,
        sewing_charge_at_order: sewingBase,
        sewing_fee: sewingBase,
        design_price_at_order: designCharge,
        embroidery_fee: designCharge,
        total_price: expectedCombined > Number(o.total_price ?? 0) ? expectedCombined : Number(o.total_price ?? 0),
      };
    });

  return (
    <SupportInboxClient
      initialInquiries={inquiries || []}
      initialNegotiations={activeNegotiations}
    />
  );
}
