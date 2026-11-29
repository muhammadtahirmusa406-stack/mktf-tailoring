import { createClient } from '@/lib/supabase/server';
import CustomerNavbar from '@/components/CustomerNavbar';
import CatalogueClient from './catalogue-client';

export default async function PublicCataloguePage() {
  const supabase = await createClient();
  const { data: items } = await supabase
    .from('marketplace_items')
    .select('id, item_type, item_code, title, category, price_ngn, unit_label, image_url, description, is_available, vendor_partners(business_name, location, logo_url)')
    .eq('is_hidden_by_admin', false)
    .order('created_at', { ascending: false });

  return (
    <>
      <CustomerNavbar />
      <CatalogueClient items={(items || []) as any} />
    </>
  );
}