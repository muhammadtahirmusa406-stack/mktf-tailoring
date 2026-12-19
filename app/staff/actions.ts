'use server';

import { createClient } from '@/utils/supabase-server';
import { redirect } from 'next/navigation';
import { checkLoginBruteForce, recordLoginAttempt } from '@/lib/security/brute-force-guard';
import { timingSafeStringEqual } from '@/lib/security/safe-redirect';

export async function loginStaffAction(
  formData: FormData
): Promise<{ success: boolean; role?: string; redirectTo?: string; error?: string; unregistered?: boolean }> {
  try {
    const email = (formData.get('email') as string)?.trim().toLowerCase();
    const password = (formData.get('password') as string)?.trim();

    if (!email || !password) {
      return { success: false, error: 'Please enter both email and password.' };
    }

    const supabase = await createClient();

    const guard = await checkLoginBruteForce(supabase, email);
    if (guard.blocked) {
      return { success: false, error: guard.message || 'Too many failed attempts. Please try again later.' };
    }

    // 1. Check if email is registered in profiles first
    const { data: existingProfile } = await supabase
      .from('profiles')
      .select('id, role, is_active')
      .ilike('email', email)
      .maybeSingle();

    if (!existingProfile) {
      await recordLoginAttempt(supabase, {
        ip: guard.ip,
        email,
        portal: 'STAFF_PORTAL',
        success: false,
        reason: 'Unregistered email attempted staff login',
      });
      return {
        success: false,
        unregistered: true,
        error: 'This email is not registered yet. Please register your Child Shop or Vendor account first.',
      };
    }

    if (existingProfile.is_active === false) {
      return {
        success: false,
        error: 'This account has been deactivated. Contact MKTF Master Admin.',
      };
    }

    const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (authError || !authData?.user) {
      const audit = await recordLoginAttempt(supabase, {
        ip: guard.ip,
        email,
        portal: 'STAFF_PORTAL',
        success: false,
        reason: authError?.message || 'Invalid login credentials',
      });
      if (audit.blocked && audit.message) {
        return { success: false, error: audit.message };
      }
      const warnSuffix =
        typeof audit.remainingAttempts === 'number' && audit.remainingAttempts <= 2
          ? ` (${audit.remainingAttempts} attempt${audit.remainingAttempts === 1 ? '' : 's'} left before 15-min security lockout)`
          : '';
      return { success: false, error: 'Incorrect password for this registered email.' + warnSuffix };
    }

    await recordLoginAttempt(supabase, {
      ip: guard.ip,
      email,
      portal: 'STAFF_PORTAL',
      success: true,
    });

    const roleRaw = (existingProfile.role || '').toLowerCase();
    if (roleRaw === 'admin' || roleRaw === 'master_admin') {
      return { success: true, role: 'MASTER_ADMIN', redirectTo: '/admin/orders' };
    }

    const { data: vendor } = await supabase
      .from('vendor_partners')
      .select('id')
      .eq('owner_profile_id', authData.user.id)
      .maybeSingle();

    if (vendor) {
      return { success: true, role: 'VENDOR', redirectTo: '/vendor/dashboard' };
    }

    const { data: shop } = await supabase
      .from('child_shops')
      .select('id, status')
      .eq('owner_profile_id', authData.user.id)
      .maybeSingle();

    if (shop) {
      return {
        success: true,
        role: 'STAFF',
        redirectTo: shop.status === 'active' || roleRaw === 'child_shop' ? '/shop/dashboard' : '/partner/status',
      };
    }

    if (roleRaw === 'tailor' || roleRaw === 'staff') {
      return { success: true, role: 'STAFF', redirectTo: '/shop/dashboard' };
    }

    return { success: true, role: 'UNASSIGNED', redirectTo: '/partner/choose' };
  } catch (err: any) {
    return { success: false, error: err.message || 'Login failed.' };
  }
}

export async function signOutAction() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect('/staff/login');
}

export async function logoutStaffAction() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect('/staff/login');
}

export async function registerChildShopAction(formData: FormData) {
  try {
    const branchName = (formData.get('branchName') as string)?.trim();
    const fullName = (formData.get('fullName') as string)?.trim();
    const email = (formData.get('email') as string)?.trim().toLowerCase();
    const password = (formData.get('password') as string)?.trim();
    const secretCode = (formData.get('secretCode') as string)?.trim();

    if (!branchName || !fullName || !email || !password || !secretCode) {
      return { success: false, error: 'All fields are required.' };
    }

    const expectedKey = process.env.STAFF_REGISTRATION_KEY;
    if (!expectedKey || !timingSafeStringEqual(secretCode, expectedKey)) {
      return { success: false, error: 'Invalid MKTF Master Access Key. Contact Master HQ.' };
    }

    const supabase = await createClient();

    const { data: authData, error: authError } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name: fullName,
          branch_name: branchName,
          role: 'tailor',
        },
      },
    });

    if (authError || !authData?.user) {
      return { success: false, error: authError?.message || 'Failed to create branch account.' };
    }

    const { error: profileError } = await supabase
      .from('profiles')
      .upsert(
        {
          id: authData.user.id,
          email,
          full_name: fullName,
          role: 'tailor',
          shop_name: branchName,
          is_active: true,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'id', ignoreDuplicates: true }
      );

    if (profileError) {
      console.warn('Profile sync warning:', profileError.message);
    }

    return { success: true };
  } catch (err: any) {
    console.error('Registration action error:', err);
    return { success: false, error: err.message || 'An unexpected error occurred.' };
  }
}
