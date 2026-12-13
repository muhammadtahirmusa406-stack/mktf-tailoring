import Link from 'next/link';
import { createClient } from '@/utils/supabase-server';
import OrdersProgressionClient from './orders-progression-client';

export const dynamic = 'force-dynamic';

export default async function AdminOrdersPage() {
  const supabase = await createClient();

  let orders: any[] = [];
  let shops: any[] = [];

  try {
    const [ordersRes, shopsRes] = await Promise.all([
      supabase.from('orders').select('*').order('created_at', { ascending: false }),
      supabase.from('child_shops').select('id, name, location').order('name', { ascending: true })
    ]);

          const rawOrders = (ordersRes.data || []).filter((o: any) => {
        if (!o.is_custom_design) return true;
        const paid = Number(o.amount_paid || 0) > 0 || ['paid', '100%_FULLY_PAID', '80%_DEPOSIT_PAID', '50%_DEPOSIT_PAID'].includes(o.payment_status || '');
        return paid;
      });
      shops = shopsRes.data || [];

      // Fallback hydration for legacy orders without direct image snapshots
      const missingStyleIds = Array.from(new Set(rawOrders.filter((o: any) => !o.sewing_style_image_url && o.sewing_style_id).map((o: any) => o.sewing_style_id)));
      const missingDesignRefs = Array.from(new Set(rawOrders.filter((o: any) => !o.design_image_url && o.design_reference_at_order).map((o: any) => o.design_reference_at_order)));

      const [{ data: fallbackStyles = [] }, { data: fallbackDesigns = [] }] = await Promise.all([
        missingStyleIds.length ? supabase.from('sewing_styles').select('id, image_url').in('id', missingStyleIds) : { data: [] },
        missingDesignRefs.length ? supabase.from('designs').select('reference_code, image_path, image_url').in('reference_code', missingDesignRefs) : { data: [] },
      ]);

      const styleMap = new Map(((fallbackStyles as any[]) || []).map((s: any) => [s.id, s.image_url]));
      const designMap = new Map(((fallbackDesigns as any[]) || []).map((d: any) => [d.reference_code, d.image_url || d.image_path]));

      orders = rawOrders.map((ord: any) => ({
        ...ord,
        sewing_style_image_url: ord.sewing_style_image_url || styleMap.get(ord.sewing_style_id) || null,
        design_image_url: ord.design_image_url || designMap.get(ord.design_reference_at_order) || null,
      }));
  } catch (err) {
    console.error('Unexpected error loading orders or shops:', err);
  }

  return (
    <div className="min-h-screen bg-[#121212] text-slate-100 p-4 sm:p-8 font-sans">
      <div className="max-w-7xl mx-auto space-y-6">
        
        {/* Navigation Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-neutral-800/80 pb-6">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/20 text-neutral-400 text-xs font-medium uppercase tracking-wider mb-2">
              <span></span> Master Atelier Production Pipeline
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#ededed]">
              Workshop Floor & Branch Routing
            </h1>
            <p className="text-xs text-neutral-400 mt-1">
              Assign garments to child shops, progress through Cutting to Pickup, and release under financial delivery gates.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/admin"
              className="px-3.5 py-2 rounded-xl bg-[#181818] hover:bg-[#222222] text-slate-200 border border-neutral-800/80 text-xs font-medium transition"
            >
              Command Hub
            </Link>
            <Link
              href="/admin/shops"
              className="px-3.5 py-2 rounded-xl bg-[#181818] hover:bg-[#222222] text-slate-200 border border-neutral-800/80 text-xs font-medium transition"
            >
              Child Shops ({shops.length})
            </Link>
            <Link
              href="/order/new"
              target="_blank"
              className="px-3.5 py-2 rounded-xl bg-[#ededed] hover:bg-white text-[#121212] text-xs font-medium transition"
            >
              + New Intake </Link>
          </div>
        </div>

        {/* Interactive Orders Progression Board */}
        <OrdersProgressionClient initialOrders={orders} availableShops={shops} />

      </div>
    </div>
  );
}
