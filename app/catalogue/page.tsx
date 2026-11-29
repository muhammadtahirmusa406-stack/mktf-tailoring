import { createClient } from '@/lib/supabase/server';
import CustomerNavbar from '@/components/CustomerNavbar';
import CatalogueClient from './catalogue-client';

export default async function PublicCataloguePage() {
  const supabase = await createClient();

  const [{ data: items }, { data: { user } }] = await Promise.all([
    supabase
      .from('marketplace_items')
      .select('id, item_type, item_code, title, category, price_ngn, unit_label, image_url, description, is_available, vendor_partners(business_name, location, logo_url)')
      .eq('is_hidden_by_admin', false)
      .order('created_at', { ascending: false }),
    supabase.auth.getUser(),
  ]);

  let returnDashboardUrl: string | null = null;
  let returnDashboardLabel = 'Return to Dashboard';

  if (user) {
    const [{ data: profile }, { data: vendor }, { data: shop }] = await Promise.all([
      supabase.from('profiles').select('role').eq('id', user.id).maybeSingle(),
      supabase.from('vendor_partners').select('id').eq('owner_profile_id', user.id).maybeSingle(),
      supabase.from('child_shops').select('id').eq('owner_profile_id', user.id).maybeSingle(),
    ]);

    const role = (profile?.role || '').toLowerCase();
    if (role === 'admin' || role === 'master_admin') {
      returnDashboardUrl = '/admin';
      returnDashboardLabel = 'Return to Admin Dashboard';
    } else if (vendor) {
      returnDashboardUrl = '/vendor/dashboard';
      returnDashboardLabel = 'Return to Vendor Dashboard';
    } else if (shop) {
      returnDashboardUrl = '/shop/dashboard';
      returnDashboardLabel = 'Return to Branch Dashboard';
    }
  }

  return (
    <>
      <CustomerNavbar />
      <CatalogueClient
        items={(items || []) as any}
        returnDashboardUrl={returnDashboardUrl}
        returnDashboardLabel={returnDashboardLabel}
      />
    </>
  );
}