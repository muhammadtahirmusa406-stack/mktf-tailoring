'use client';

import React, { useMemo, useState } from 'react';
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
    <div className="min-h-screen bg-[#121212] text-white p-4 md:p-8">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-widest text-neutral-400">MKTF Marketplace</span>
            <h1 className="text-3xl font-semibold tracking-tight mt-1">Fabrics & Designs Catalogue</h1>
            <p className="text-sm text-neutral-400 mt-1">
              Pick a fabric or design using its unique code (<span className="font-mono text-neutral-200">FAB-XXXX</span> / <span className="font-mono text-neutral-200">DSN-XXXX</span>) to attach straight to your order.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {returnDashboardUrl && (
              <Link
                href={returnDashboardUrl}
                className="px-4 py-2.5 rounded-xl bg-[#222222] hover:bg-[#2c2c2c] border border-neutral-700/80 text-white text-xs font-bold whitespace-nowrap transition"
              >
                ← {returnDashboardLabel || 'Return to Dashboard'}
              </Link>
            )}
            <Link
              href="/vendor/apply"
              className="px-4 py-2.5 rounded-xl bg-[#222222] border border-neutral-700/80 text-neutral-200 hover:bg-[#2c2c2c] text-xs font-bold whitespace-nowrap"
            >
              + Become a Fabric Dealer / Design Creator
            </Link>
          </div>
        </div>

        {/* Filters */}
        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between bg-[#181818] border border-neutral-800/80 p-3 rounded-2xl">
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
                  tab === t.id ? 'bg-[#ededed] text-[#121212]' : 'bg-[#121212] text-neutral-300 hover:bg-[#222222]'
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
            className="sm:w-80 px-4 py-2 rounded-xl bg-[#121212] border border-neutral-800/80 text-sm text-white focus:outline-none focus:border-neutral-500"
          />
        </div>

        {/* Grid */}
        {filtered.length === 0 ? (
          <div className="bg-[#181818] border border-neutral-800/80 rounded-2xl p-12 text-center text-neutral-400 text-sm">
            No matching fabrics or designs found yet.
          </div>
        ) : (
          <div className="grid" style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${density.minCardWidth}, 1fr))`, gap: density.gap }}>
            {filtered.map((item) => (
              <div key={item.id} className="bg-[#181818] border border-neutral-800/80 rounded-2xl overflow-hidden flex flex-col">
                <div className="relative bg-[#121212]" style={{ height: density.imageHeight }}>
                  <img src={item.image_url} alt={item.title} className="w-full h-full object-cover" />
                  <span className="absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-[#121212]/90 border border-amber-400/60 text-neutral-200 font-mono text-xs font-semibold tracking-tight tracking-wider">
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
                      <span className="text-neutral-400 font-bold uppercase">{item.category}</span>
                      <span className="flex items-center gap-1.5 text-neutral-300 font-semibold">{item.vendor_partners?.logo_url && <img src={item.vendor_partners.logo_url} alt={item.vendor_partners.business_name} className="w-5 h-5 rounded-full object-cover border border-neutral-700" />}<span>{item.vendor_partners?.business_name || 'MKTF Partner'}</span></span>
                    </div>
                    <h2 className="font-bold text-white text-base mt-1">{item.title}</h2>
                    {item.description && <p className="text-xs text-neutral-400 mt-1 line-clamp-2">{item.description}</p>}
                    <div className="text-lg font-semibold tracking-tight text-emerald-400 mt-2">
                      ₦{item.price_ngn.toLocaleString()}{' '}
                      <span className="text-xs font-normal text-neutral-400">{item.unit_label}</span>
                    </div>
                  </div>
                  <Link
                    href={`/order?item_code=${encodeURIComponent(item.item_code)}&item_type=${item.item_type}&item_title=${encodeURIComponent(item.title)}&item_price=${item.price_ngn}`}
                    className={`w-full py-2.5 rounded-xl text-center text-xs font-semibold tracking-tight transition ${
                      item.is_available
                        ? 'bg-amber-500 hover:bg-amber-400 text-neutral-950'
                        : 'bg-[#222222] text-slate-500 pointer-events-none'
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