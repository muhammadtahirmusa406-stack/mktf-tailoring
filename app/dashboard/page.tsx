import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export default async function DashboardPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/order/new');
  }

  const [{ data: profile }, { data: shop }, { data: vendor }] = await Promise.all([
    supabase.from('profiles').select('role').eq('id', user.id).maybeSingle(),
    supabase.from('child_shops').select('id, status').eq('owner_profile_id', user.id).maybeSingle(),
    supabase.from('vendor_partners').select('id').eq('owner_profile_id', user.id).maybeSingle(),
  ]);

  const role = (profile?.role || '').toLowerCase();

  if (role === 'admin' || role === 'master_admin') {
    redirect('/admin');
  }

  if (shop) {
    redirect(shop.status === 'active' || role === 'child_shop' ? '/shop/dashboard' : '/partner/status');
  }

  if (vendor || role === 'vendor' || role === 'fabric_dealer' || role === 'design_creator') {
    redirect('/vendor/dashboard');
  }

  if (role === 'tailor' || role === 'child_shop' || role === 'staff') {
    redirect('/shop/dashboard');
  }

  redirect('/order/new');
}
