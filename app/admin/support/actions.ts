'use server';

import { requireAdmin } from '@/lib/security/auth-guards';
import { revalidatePath } from 'next/cache';

export async function replyToSupportInquiryAction(
  inquiryId: string,
  replyText: string,
  newStatus: 'REPLIED' | 'RESOLVED' = 'REPLIED'
): Promise<{ success: boolean; error?: string }> {
  const auth = await requireAdmin();
  if (!auth.ok) {
    return { success: false, error: auth.error };
  }

  if (!inquiryId || !replyText.trim()) {
    return { success: false, error: 'Reply message cannot be empty.' };
  }

  const supabase = auth.supabase;
  const { error } = await supabase
    .from('support_inquiries')
    .update({
      admin_reply: replyText.trim(),
      status: newStatus,
      replied_at: new Date().toISOString(),
    })
    .eq('id', inquiryId);

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath('/admin/support');
  revalidatePath('/contact');
  return { success: true };
}