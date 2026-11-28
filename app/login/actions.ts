'use server';

import { createClient } from '@/lib/supabase/server';
import { checkLoginBruteForce, recordLoginAttempt } from '@/lib/security/brute-force-guard';

export async function loginWorkshopUserAction(
  emailRaw: string,
  passwordRaw: string
): Promise<{ success: boolean; redirectTo?: string; error?: string }> {
  try {
    const email = (emailRaw || '').trim().toLowerCase();
    const password = passwordRaw || '';

    if (!email || !password) {
      return { success: false, error: 'Please enter both email and password.' };
    }

    const supabase = await createClient();

    const guard = await checkLoginBruteForce(supabase, email);
    if (guard.blocked) {
      return { success: false, error: guard.message || 'Too many failed attempts. Please try again later.' };
    }

    const { data, error: signInError } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (signInError || !data?.user) {
      const audit = await recordLoginAttempt(supabase, {
        ip: guard.ip,
        email,
        portal: 'WORKSHOP_PORTAL',
        success: false,
        reason: signInError?.message || 'Invalid login credentials',
      });
      if (audit.blocked && audit.message) {
        return { success: false, error: audit.message };
      }
      const warnSuffix =
        typeof audit.remainingAttempts === 'number' && audit.remainingAttempts <= 2
          ? ` (${audit.remainingAttempts} attempt${audit.remainingAttempts === 1 ? '' : 's'} left before 15-min security lockout)`
          : '';
      return { success: false, error: (signInError?.message || 'Invalid login credentials.') + warnSuffix };
    }

    await recordLoginAttempt(supabase, {
      ip: guard.ip,
      email,
      portal: 'WORKSHOP_PORTAL',
      success: true,
    });

    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', data.user.id)
      .maybeSingle();

    const role = (profile?.role || '').toLowerCase();
    if (role === 'admin' || role === 'master_admin') {
      return { success: true, redirectTo: '/admin' };
    }

    const { data: shop } = await supabase
      .from('child_shops')
      .select('id, status')
      .eq('owner_profile_id', data.user.id)
      .maybeSingle();

    if (shop) {
      return {
        success: true,
        redirectTo: shop.status === 'active' || role === 'child_shop' ? '/shop/dashboard' : '/partner/status',
      };
    }

        const { data: vendor } = await supabase
      .from('vendor_partners')
      .select('id')
      .eq('owner_profile_id', data.user.id)
      .maybeSingle();

    if (vendor) {
      return { success: true, redirectTo: '/vendor/dashboard' };
    }

    return { success: true, redirectTo: '/staff/branch-floor' };
  } catch (err: any) {
    return { success: false, error: err.message || 'Authentication error.' };
  }
}