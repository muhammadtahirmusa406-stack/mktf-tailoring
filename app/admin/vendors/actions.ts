'use server';

import { createClient } from '@/lib/supabase/server';
import { requireAdmin } from '@/lib/security/auth-guards';
import { revalidatePath } from 'next/cache';

export async function updateVendorStatusAction(vendorId: string, status: 'active' | 'suspended' | 'pending') {
  const auth = await requireAdmin();
  if (!auth.ok) return { success: false, error: auth.error };

  const supabase = auth.supabase;
  const { error } = await supabase
    .from('vendor_partners')
    .update({ status })
    .eq('id', vendorId);

  if (error) return { success: false, error: error.message };
  revalidatePath('/admin/shops');
  revalidatePath('/admin/vendors');
  revalidatePath('/catalogue');
  return { success: true };
}

export async function approveVendorApplicationAction(formData: FormData) {
  const vendorId = formData.get('vendorId') as string;
  if (!vendorId) return;
  await updateVendorStatusAction(vendorId, 'active');
}

export async function declineVendorApplicationAction(formData: FormData) {
  const auth = await requireAdmin();
  if (!auth.ok) return;

  const vendorId = formData.get('vendorId') as string;
  if (!vendorId) return;
  await auth.supabase.from('vendor_partners').delete().eq('id', vendorId);
  revalidatePath('/admin/shops');
  revalidatePath('/admin/vendors');
  revalidatePath('/catalogue');
}

export async function toggleVendorPartnerStatusAction(formData: FormData) {
  const vendorId = formData.get('vendorId') as string;
  const currentStatus = formData.get('currentStatus') as string;
  if (!vendorId) return;
  const nextStatus = currentStatus === 'active' ? 'suspended' : 'active';
  await updateVendorStatusAction(vendorId, nextStatus);
}