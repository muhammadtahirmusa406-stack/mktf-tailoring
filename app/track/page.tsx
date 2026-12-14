import { createClient } from '@/lib/supabase/server';
import TrackOrderPageClient from './client-track';

export const dynamic = 'force-dynamic';

export default async function TrackOrderPage({
  searchParams,
}: {
  searchParams: Promise<{ query?: string; ref?: string }>;
}) {
  const params = await searchParams;
  const cleanQuery = (params.query || params.ref || '').trim();

  let order: any = null;
  let customerOrders: any[] = [];

  if (cleanQuery) {
    const supabase = await createClient();

    const isReference = cleanQuery.toUpperCase().startsWith('ORD-') || /[a-zA-Z]/.test(cleanQuery);

    let matchedList: any[] = [];
    if (isReference) {
      const { data } = await supabase
        .from('orders')
        .select('*')
        .ilike('order_reference', `%${cleanQuery}%`)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (data) matchedList = [data];
    } else {
      const digitsOnly = cleanQuery.replace(/\D/g, '');
      const phoneSuffix = digitsOnly.length >= 8 ? digitsOnly.slice(-9) : digitsOnly;

      const { data: matchedOrders } = await supabase
        .from('orders')
        .select('*')
        .or(`customer_phone.ilike.%${phoneSuffix}%,order_reference.ilike.%${cleanQuery}%`)
        .order('created_at', { ascending: false });

      if (matchedOrders && matchedOrders.length > 0) {
        matchedList = matchedOrders;
      }
    }

    if (matchedList.length > 0) {
      const hasCustom = matchedList.some((o: any) => o.is_custom_design);
      let stylePriceById = new Map<string, number>();
      let stylePriceByName = new Map<string, number>();

      if (hasCustom) {
        const { data: styles } = await supabase
          .from('sewing_styles')
          .select('id, name, sewing_charge, base_price');
        for (const st of styles || []) {
          const charge = Number(st.sewing_charge ?? st.base_price ?? 0);
          if (st.id) stylePriceById.set(String(st.id), charge);
          if (st.name) stylePriceByName.set(String(st.name).trim().toLowerCase(), charge);
        }
      }

      customerOrders = matchedList.map((o: any) => {
        if (!o.is_custom_design) return o;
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
        const reconciledTotal =
          expectedCombined > Number(o.total_price ?? 0) ? expectedCombined : Number(o.total_price ?? 0);

        return {
          ...o,
          sewing_charge_at_order: sewingBase,
          sewing_fee: sewingBase,
          design_price_at_order: designCharge,
          embroidery_fee: designCharge,
          total_price: reconciledTotal,
        };
      });

      order = customerOrders[0];
    }
  }

  return (
    <TrackOrderPageClient
      order={order}
      customerOrders={customerOrders}
      rawQuery={cleanQuery}
      searched={Boolean(cleanQuery)}
    />
  );
}
