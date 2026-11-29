import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import VendorDashboardClient from './vendor-dashboard-client';

export default async function VendorDashboardPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login?next=/vendor/dashboard');
  }

  const { data: vendor } = await supabase
    .from('vendor_partners')
    .select('id, business_name, partner_type, status, location, logo_url')
    .eq('owner_profile_id', user.id)
    .maybeSingle();

  if (!vendor) {
    redirect('/vendor/apply');
  }

  const { data: items } = await supabase
    .from('marketplace_items')
    .select('id, item_code, title, category, price_ngn, unit_label, image_url, description, is_available')
    .eq('vendor_id', vendor.id)
    .order('created_at', { ascending: false });

  return <VendorDashboardClient vendor={vendor as any} items={(items || []) as any} />;
}