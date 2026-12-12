import { createClient } from '@/lib/supabase/server';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string): boolean {
  return UUID_REGEX.test(value.trim());
}

export async function requireAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { ok: false as const, error: 'Authentication required.' };
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .maybeSingle();

  const role = String(profile?.role || '').toLowerCase();
  if (role !== 'admin' && role !== 'master_admin') {
    return { ok: false as const, error: 'Unauthorized: Master Admin access required.' };
  }

  return { ok: true as const, supabase, user, role };
}

export async function requireStaff() {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { ok: false as const, error: 'Authentication required.' };
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('role, child_shop_id')
    .eq('id', user.id)
    .maybeSingle();

  const role = String(profile?.role || '').toLowerCase();
  const isAdmin = role === 'admin' || role === 'master_admin';

  if (isAdmin) {
    return {
      ok: true as const,
      supabase,
      user,
      role,
      isAdmin: true,
      shopId: (profile?.child_shop_id as string | null) ?? null,
    };
  }

  let shopId: string | null = (profile?.child_shop_id as string | null) ?? null;
  if (!shopId) {
    const { data: ownedShop } = await supabase
      .from('child_shops')
      .select('id, status')
      .eq('owner_profile_id', user.id)
      .eq('status', 'active')
      .maybeSingle();

    shopId = ownedShop?.id ?? null;
  } else {
    const { data: assignedShop } = await supabase
      .from('child_shops')
      .select('id, status')
      .eq('id', shopId)
      .maybeSingle();
    if (assignedShop && assignedShop.status !== 'active') {
      shopId = null;
    }
  }

  if (!shopId) {
    return { ok: false as const, error: 'Unauthorized: Active branch workshop access required.' };
  }

  return {
    ok: true as const,
    supabase,
    user,
    role,
    isAdmin: false,
    shopId,
  };
}

export async function requireVendor() {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { ok: false as const, error: 'Authentication required.' };
  }

  const { data: vendor } = await supabase
    .from('vendor_partners')
    .select('id, status')
    .eq('owner_profile_id', user.id)
    .maybeSingle();

  if (!vendor) {
    return { ok: false as const, error: 'Unauthorized: Vendor profile not found.' };
  }

  return { ok: true as const, supabase, user, vendor };
}
