'use client';

import React, { useState } from 'react';
import { useMobileBackOverlay, useMobileBackState } from '@/hooks/use-mobile-back-nav';
import Link from 'next/link';
import ImageLightboxModal from '@/components/ui/image-lightbox-modal';
import { updateShopOrderStatusAction } from './actions';


  const formatDimensionLabel = (key: string, idx: number) => {
    // If it's already a clean string name
    if (!key.includes('-') && key.length < 25) {
      return key.replace(/_/g, ' ');
    }
    // Standard ordered dimension fallbacks for Hausa bespoke tailoring
    const defaultLabels = ['Neck (Wuya)', 'Chest (Gaba)', 'Sleeve (Hannu)', 'Kaftan Length', 'Trouser Length', 'Waist (Kugu)', 'Thigh', 'Cuff'];
    return defaultLabels[idx] || `Dimension #${idx + 1}`;
  };
  
export default function ShopFloorClient({ initialOrders, shopName, shopId }: any) {
  const [orders, setOrders] = useState<any[]>(initialOrders);
  const [filter, setFilter] = useState<string>('ALL');
  const [lightboxImg, setLightboxImg] = useState<{ src: string; title: string } | null>(null);
  useMobileBackOverlay(Boolean(lightboxImg), () => setLightboxImg(null), 'shop-floor-lightbox');
  useMobileBackState(filter, setFilter, 'ALL', 'shop-floor-filter');
  const [loadingId, setLoadingId] = useState<string | null>(null);

  const stages = ['CUTTING', 'EMBROIDERY', 'SEWING', 'READY FOR PICKUP', 'COMPLETED'];

  const handleStageChange = async (orderId: string, nextStage: string) => {
    setLoadingId(orderId);
    try {
      const res = await updateShopOrderStatusAction(orderId, nextStage);
      if (res?.success) {
        setOrders(prev => prev.map(o => o.id === orderId ? { ...o, status: nextStage } : o));
      } else {
        alert(res?.error || 'Failed to advance stage');
      }
    } catch (err: any) {
      alert('Error updating stage: ' + err.message);
    } finally {
      setLoadingId(null);
    }
  };

  const filteredOrders = filter === 'ALL'
    ? orders
    : orders.filter(o => o.status === filter);

  return (
    <div className="space-y-6">
      
      {/* Stage Filter Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 border-b border-neutral-800/80">
        <button
          onClick={() => setFilter('ALL')}
          className={`px-3 py-1.5 rounded-lg text-xs font-medium transition whitespace-nowrap ${
            filter === 'ALL' ? 'bg-amber-500 text-neutral-950' : 'bg-[#181818] text-neutral-400 hover:text-[#ededed]'
          }`}
        >
          All Orders ({orders.length})
        </button>
        {stages.map(st => {
          const count = orders.filter(o => o.status === st).length;
          return (
            <button
              key={st}
              onClick={() => setFilter(st)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition whitespace-nowrap ${
                filter === st ? 'bg-amber-500 text-neutral-950' : 'bg-[#181818] text-neutral-400 hover:text-[#ededed]'
              }`}
            >
              {st} ({count})
            </button>
          );
        })}
      </div>

      {/* Orders Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filteredOrders.map((ord) => {
          const balance = Number(ord.total_price) - Number(ord.amount_paid);
          const isPaid = ord.payment_status === '100%_FULLY_PAID' || balance <= 0;
          const currentStageIdx = stages.indexOf(ord.status);
          const nextStage = stages[currentStageIdx + 1];

          return (
            <div
              key={ord.id}
              className="p-5 rounded-2xl bg-[#181818] border border-neutral-800/80 hover:border-neutral-700/80 transition flex flex-col justify-between shadow-lg space-y-4"
            >
              {/* Card Header */}
              <div>
                <div className="flex items-center justify-between border-b border-neutral-800/80 pb-3">
                  <div>
                    <span className="text-[10px] uppercase font-medium text-slate-500">Job Reference</span>
                    <p className="text-base font-medium tracking-tight text-neutral-400 font-mono">{ord.order_reference}</p>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-medium bg-amber-500/10 text-neutral-400 border border-amber-500/20">
                    {ord.status}
                  </span>
                </div>

                <div className="mt-3 flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium text-slate-100">{ord.customer_name}</p>
                    <p className="text-xs text-neutral-400 font-mono mt-0.5">{ord.customer_phone}</p>
                    {(ord.yards ?? ord.customer_measurements?.yards_ordered) && (
                      <p className="mt-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/30 text-[11px] font-semibold text-amber-300 font-mono">
                        ✂️ {ord.yards ?? ord.customer_measurements?.yards_ordered} yards
                        {(ord.recipient_category ?? ord.customer_measurements?.recipient_category)
                          ? ` • ${String(ord.recipient_category ?? ord.customer_measurements?.recipient_category).toUpperCase()}`
                          : ''}
                      </p>
                    )}
                  </div>

                  {/* Style Cut & Embroidery Design Previews */}
                  <div className="flex items-center gap-2 flex-shrink-0">
                    {ord.sewing_style_image_url && (
                      <div
                        onClick={() => setLightboxImg({ src: ord.sewing_style_image_url, title: `${ord.customer_name} - Style: ${ord.sewing_style_name_at_order || 'Cut'}` })}
                        className="cursor-pointer relative group w-12 h-12 rounded-lg overflow-hidden border border-neutral-700/80 bg-[#121212]"
                        title="View Garment Cut"
                      >
                        <img src={ord.sewing_style_image_url} alt="Cut" className="w-full h-full object-cover group-hover:scale-105 transition" />
                        <span className="absolute top-0 left-0 bg-[#181818]/80 text-[8px] font-medium text-neutral-300 px-1 rounded-br">CUT</span>
                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition text-[10px]">
                          </div>
                      </div>
                    )}
                    {ord.design_image_url && (
                      <div
                        onClick={() => setLightboxImg({ src: ord.design_image_url, title: `${ord.customer_name} - Design: ${ord.design_name_at_order || ord.design_reference_at_order || 'Artwork'}` })}
                        className="cursor-pointer relative group w-12 h-12 rounded-lg overflow-hidden border border-amber-500/40 bg-[#121212]"
                        title="View Embroidery Design"
                      >
                        <img src={ord.design_image_url} alt="Design" className="w-full h-full object-cover group-hover:scale-105 transition" />
                        <span className="absolute top-0 left-0 bg-amber-500/90 text-[8px] font-medium text-neutral-950 px-1 rounded-br">ART</span>
                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition text-[10px]">
                          </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Measurements Summary Chips */}
                {ord.customer_measurements && (
                  <div className="mt-3 p-3 rounded-xl bg-[#121212] border border-neutral-800/80">
                    <p className="text-[10px] font-medium uppercase text-slate-500 mb-1.5">Artisan Dimensions</p>
                    <div className="grid grid-cols-3 gap-2 text-center text-xs">
                      {Object.entries(ord.customer_measurements).slice(0, 8).map(([k, v]: [string, any], idx: number) => (
                        <div key={k} className="p-1 rounded bg-[#181818] border border-neutral-800/80">
                          <span className="text-[9px] text-neutral-400 uppercase block truncate">{formatDimensionLabel(k, idx)}</span>
                          <span className="font-medium text-neutral-400 font-mono">{v}&quot;</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Financial & Customer Delivery Request Banner */}
              <div className="pt-2 border-t border-neutral-800/80 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-neutral-400">Balance:</span>
                  <span className={`font-medium ${isPaid ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {isPaid ? '✓ Fully Settled' : `₦${balance.toLocaleString()} Due`}
                  </span>
                </div>

                {(ord.status === 'READY FOR PICKUP' || ord.status === 'COMPLETED') && (
                  ord.delivery_method === 'delivery' ? (
                    <div className="p-2.5 rounded-xl bg-amber-500/10 border border-neutral-700 text-amber-100 space-y-1">
                      <div className="font-medium tracking-tight text-neutral-400 text-[11px] uppercase tracking-wider">
                        Delivery Requested by Customer
                      </div>
                      {(ord.delivery_state || ord.delivery_lga) && (
                        <p className="text-[11px] font-medium text-amber-200">
                          {[ord.delivery_lga ? `${ord.delivery_lga} LGA` : null, ord.delivery_state ? `${ord.delivery_state} State` : null].filter(Boolean).join(', ')}
                        </p>
                      )}
                      <p className="text-[11px] text-slate-200">{ord.delivery_address}</p>
                      {ord.delivery_phone && (
                        <p className="text-[11px] text-neutral-200 font-mono">
                          Primary Tel: <a href={`tel:${ord.delivery_phone}`} className="underline">{ord.delivery_phone}</a>
                        </p>
                      )}
                      {ord.delivery_alt_phone && (
                        <p className="text-[11px] text-emerald-300 font-mono">
                          In-Case Tel: <a href={`tel:${ord.delivery_alt_phone}`} className="underline">{ord.delivery_alt_phone}</a>
                        </p>
                      )}
                      {ord.delivery_notes && (
                        <p className="text-[10px] text-neutral-400">Note: {ord.delivery_notes}</p>
                      )}
                    </div>
                  ) : (
                    <div className="flex items-center justify-between text-[11px] text-neutral-400">
                      <span>Handover Mode:</span>
                      <span className="font-medium text-neutral-300">In-Shop Pickup</span>
                    </div>
                  )
                )}
              </div>

              {/* Actions */}
              <div className="grid grid-cols-2 gap-2 pt-1">
                <Link
                  href={`/admin/orders/${ord.id}/print`}
                  target="_blank"
                  className="px-3 py-2 rounded-xl bg-[#222222] hover:bg-[#2c2c2c] text-slate-200 text-xs font-medium text-center border border-neutral-700/80 transition"
                >
                  Print Slip
                </Link>

                {nextStage ? (
                  <button
                    disabled={loadingId === ord.id}
                    onClick={() => handleStageChange(ord.id, nextStage)}
                    className="px-3 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-neutral-950 text-xs font-medium text-center transition shadow-sm"
                  >
                    {loadingId === ord.id ? 'Saving...' : `Advance → ${nextStage}`}
                  </button>
                ) : (
                  <span className="px-3 py-2 rounded-xl bg-emerald-500/10 text-emerald-400 text-xs font-medium text-center border border-emerald-500/20">
                    Completed ✓
                  </span>
                )}
              </div>

            </div>
          );
        })}

        {filteredOrders.length === 0 && (
          <div className="col-span-full py-12 text-center text-slate-500 text-sm bg-[#181818]/40 rounded-2xl border border-neutral-800/80">
            No orders found under {filter} stage for this branch workshop.
          </div>
        )}
      </div>

      {/* Lightbox Preview */}
      <ImageLightboxModal
        src={lightboxImg?.src || null}
        alt={lightboxImg?.title}
        onClose={() => setLightboxImg(null)}
      />
    </div>
  );
}
