'use server';

import { requireAdmin } from '@/lib/security/auth-guards';
import { revalidatePath } from 'next/cache';
import { sendAppNotification } from '@/lib/notifications/send-notification';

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
  const { data: inquiry } = await supabase
    .from('support_inquiries')
    .select('user_id, email, phone, subject')
    .eq('id', inquiryId)
    .maybeSingle();

  let targetUserId = inquiry?.user_id || null;
  if (!targetUserId && inquiry?.email) {
    const { data: prof } = await supabase
      .from('profiles')
      .select('id')
      .ilike('email', inquiry.email)
      .maybeSingle();
    targetUserId = prof?.id || null;
  }

  if (targetUserId) {
    await sendAppNotification({
      userId: targetUserId,
      eventType: 'negotiation_reply',
      title: 'Atelier Support Replied',
      body: replyText.trim().slice(0, 120),
      actionUrl: '/contact',
    });
  }

  revalidatePath('/contact');
  return { success: true };
}