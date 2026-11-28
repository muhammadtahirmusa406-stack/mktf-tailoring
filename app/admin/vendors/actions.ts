'use server';

import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';

export async function updateVendorStatusAction(vendorId: string, status: 'active' | 'suspended' | 'pending') {
  const supabase = await createClient();
  const { error } = await supabase
    .from('vendor_partners')
    .update({ status })
    .eq('id', vendorId);

  if (error) return { success: false, error: error.message };
  revalidatePath('/admin/vendors');
  revalidatePath('/catalogue');
  return { success: true };
}