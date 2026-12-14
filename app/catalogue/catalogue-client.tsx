'use client';

import React, { useMemo, useState } from 'react';
import { useMobileBackState } from '@/hooks/use-mobile-back-nav';
import Link from 'next/link';
import { getGridDensity } from '@/lib/ui/grid-density';

type CatalogueItem = {
  id: string;
  item_type: 'fabric' | 'design';
  item_code: string;
  title: string;
  category: string;
  price_ngn: number;
  unit_label: string;
  image_url: string;
  description: string | null;
  is_available: boolean;
  vendor_partners?: { business_name: string; location: string; logo_url?: string | null } | null;
};

export default function CatalogueClient({ items, returnDashboardUrl, returnDashboardLabel }: { items: CatalogueItem[]; returnDashboardUrl?: string | null; returnDashboardLabel?: string }) {
  const [tab, setTab] = useState<'all' | 'fabric' | 'design'>('all');
  useMobileBackState(tab, setTab, 'all', 'catalogue-tab');
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (tab !== 'all' && item.item_type !== tab) return false;
      if (!q) return true;
      return (
        item.item_code.toLowerCase().includes(q) ||
        item.title.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        (item.vendor_partners?.business_name || '').toLowerCase().includes(q)
      );
    });
  }, [items, tab, query]);

  const density = getGridDensity(filtered.length);

  return (
    <div className="min-h-screen bg-[#f8fafc] text-slate-900 p-4 md:p-8">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-widest text-slate-500">MKTF Marketplace</span>
            <h1 className="text-3xl font-semibold tracking-tight mt-1">Fabrics & Designs Catalogue</h1>
            <p className="text-sm text-slate-500 mt-1">
              Pick a fabric or design using its unique code (<span className="font-mono text-slate-800">FAB-XXXX</span> / <span className="font-mono text-slate-800">DSN-XXXX</span>) to attach straight to your order.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {returnDashboardUrl && (
              <Link
                href={returnDashboardUrl}
                className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-800 text-xs font-bold whitespace-nowrap transition"
              >
                ← {returnDashboardLabel || 'Return to Dashboard'}
              </Link>
            )}
            <Link
              href="/vendor/apply"
              className="px-4 py-2.5 rounded-xl bg-slate-100 border border-slate-300 text-slate-800 hover:bg-slate-200 text-xs font-bold whitespace-nowrap"
            >
              + Become a Fabric Dealer / Design Creator
            </Link>
          </div>
        </div>

        {/* Filters */}
        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between bg-white border border-slate-200 p-3 rounded-2xl">
          <div className="flex gap-2">
            {[
              { id: 'all', label: 'All Items' },
              { id: 'fabric', label: '🧵 Fabrics' },
              { id: 'design', label: '✂️ Creator Designs' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id as any)}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition ${
                  tab === t.id ? 'bg-[#0f172a] text-white' : 'bg-[#f8fafc] text-slate-700 hover:bg-slate-100'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by code (e.g. FAB-0001), fabric, or dealer..."
            className="sm:w-80 px-4 py-2 rounded-xl bg-[#f8fafc] border border-slate-200 text-sm text-white focus:outline-none focus:border-neutral-500"
          />
        </div>

        {/* Grid */}
        {filtered.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center text-slate-500 text-sm">
            No matching fabrics or designs found yet.
          </div>
        ) : (
          <div className="grid" style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${density.minCardWidth}, 1fr))`, gap: density.gap }}>
            {filtered.map((item) => (
              <div key={item.id} className="bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col">
                <div className="relative bg-[#f8fafc]" style={{ height: density.imageHeight }}>
                  <img src={item.image_url} alt={item.title} className="w-full h-full object-cover" />
                  <span className="absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-slate-900/90 border border-amber-400/60 text-slate-800 font-mono text-xs font-semibold tracking-tight tracking-wider">
                    {item.item_code}
                  </span>
                  {!item.is_available && (
                    <span className="absolute top-3 right-3 px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[10px] font-bold uppercase">
                      Sold Out
                    </span>
                  )}
                </div>
                <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                  <div>
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-500 font-bold uppercase">{item.category}</span>
                      <span className="flex items-center gap-1.5 text-slate-700 font-semibold">{item.vendor_partners?.logo_url && <img src={item.vendor_partners.logo_url} alt={item.vendor_partners.business_name} className="w-5 h-5 rounded-full object-cover border border-slate-300" />}<span>{item.vendor_partners?.business_name || 'MKTF Partner'}</span></span>
                    </div>
                    <h2 className="font-bold text-white text-base mt-1">{item.title}</h2>
                    {item.description && <p className="text-xs text-slate-500 mt-1 line-clamp-2">{item.description}</p>}
                    <div className="text-lg font-semibold tracking-tight text-emerald-400 mt-2">
                      ₦{item.price_ngn.toLocaleString()}{' '}
                      <span className="text-xs font-normal text-slate-500">{item.unit_label}</span>
                    </div>
                  </div>
                  <Link
                    href={`/order/new?${item.item_type === 'fabric' ? 'fabric' : 'design'}=${encodeURIComponent(item.item_code)}`}
                    className={`w-full py-2.5 rounded-xl text-center text-xs font-semibold tracking-tight transition ${
                      item.is_available
                        ? 'bg-[#0f172a] hover:bg-slate-800 text-white'
                        : 'bg-slate-100 text-slate-500 pointer-events-none'
                    }`}
                  >
                    {item.is_available ? `Order with ${item.item_code} →` : 'Currently Unavailable'}
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}