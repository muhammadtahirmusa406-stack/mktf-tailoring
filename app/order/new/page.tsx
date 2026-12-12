import { createClient } from '@/utils/supabase-server';
import OrderCatalogClient from './client-catalog';

export const dynamic = 'force-dynamic';

export default async function OrderBookingPage({
  searchParams,
}: {
  searchParams?: Promise<{ fabric?: string; design?: string }>;
}) {
  const resolvedParams = searchParams ? await searchParams : {};
  const supabase = await createClient();

  const [
    { data: sewingStyles = [] },
    { data: designs = [] },
    { data: styleMeasurements = [] },
    { data: vendorFabrics = [] },
  ] = await Promise.all([
    supabase
      .from('sewing_styles')
      .select('id, name, description, sewing_charge, base_price, image_url')
      .eq('is_active', true)
      .order('created_at', { ascending: false }),
    supabase
      .from('embroidery_designs')
      .select('id, name, code, category_name, price, image_url')
      .eq('is_active', true)
      .order('created_at', { ascending: false }),
    supabase
      .from('sewing_style_measurements')
      .select(`
        id,
        sewing_style_id,
        display_order,
        is_required,
        measurement_definitions (
          id,
          name,
          hausa_name,
          key
        )
      `)
      .eq('is_active', true)
      .order('display_order', { ascending: true }),
    supabase
      .from('marketplace_items')
      .select('id, vendor_id, item_code, title, category, price_ngn, unit_label, image_url, description, vendor_partners(business_name, location, logo_url)')
      .eq('item_type', 'fabric')
      .eq('is_available', true)
      .eq('is_hidden_by_admin', false)
      .order('created_at', { ascending: false }),
  ]);

  return (
    <OrderCatalogClient
      initialStyles={sewingStyles || []}
      initialDesigns={designs || []}
      initialStyleMeasurements={styleMeasurements || []}
      initialFabrics={vendorFabrics || []}
      preselectedFabricCode={resolvedParams?.fabric || null}
      preselectedDesignCode={resolvedParams?.design || null}
    />
  );
}