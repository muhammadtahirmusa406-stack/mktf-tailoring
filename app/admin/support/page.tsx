import { createClient } from '@/utils/supabase-server';
import SupportInboxClient from './support-inbox-client';

export const dynamic = 'force-dynamic';

export default async function AdminSupportPage() {
  const supabase = await createClient();

  const [{ data: inquiries }, { data: customOrders }] = await Promise.all([
    supabase
      .from('support_inquiries')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100),
    supabase
      .from('orders')
      .select('*')
      .eq('is_custom_design', true)
      .order('created_at', { ascending: false })
      .limit(100),
  ]);

  // Separate active unpaid negotiations from already-converted paid orders
  const allCustom = customOrders || [];
  const activeNegotiations = allCustom.filter(
    (o: any) =>
      Number(o.amount_paid || 0) <= 0 &&
      !['paid', '100%_FULLY_PAID', '80%_DEPOSIT_PAID', '50%_DEPOSIT_PAID'].includes(o.payment_status || '')
  );

  return (
    <SupportInboxClient
      initialInquiries={inquiries || []}
      initialNegotiations={activeNegotiations}
    />
  );
}
