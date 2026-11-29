'use client';

import React, { useRef, useState } from 'react';
import Link from 'next/link';
import {
  uploadMarketplaceItemAction,
  toggleItemAvailabilityAction,
  deleteMarketplaceItemAction,
  uploadVendorLogoAction,
} from '../actions';

type Vendor = {
  id: string;
  business_name: string;
  partner_type: 'fabric_dealer' | 'design_creator';
  status: 'pending' | 'active' | 'suspended';
  location: string;
  logo_url?: string | null;
};

type Item = {
  id: string;
  item_code: string;
  title: string;
  category: string;
  price_ngn: number;
  unit_label: string;
  image_url: string;
  description: string | null;
  is_available: boolean;
};

const FABRIC_CATEGORIES = ['Atiku', 'Cashmere', 'Senator', 'Lace', 'Shadda / Bazin', 'Ankara', 'Silk / Wool', 'Other Fabric'];
const DESIGN_CATEGORIES = ['Kaftan', 'Agbada', 'Babban Riga', 'Senator Wear', 'Two-Piece', 'Embroidery Pattern', 'Other Design'];

export default function VendorDashboardClient({ vendor, items: initialItems }: { vendor: Vendor; items: Item[] }) {
  const isFabric = vendor.partner_type === 'fabric_dealer';
  const categories = isFabric ? FABRIC_CATEGORIES : DESIGN_CATEGORIES;
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  const [logoUrl, setLogoUrl] = useState<string | null>(vendor.logo_url || null);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [selectedCount, setSelectedCount] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const initials = vendor.business_name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('');

  async function handleLogoChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingLogo(true);
    setMessage(null);
    const fd = new FormData();
    fd.set('logo', file);
    const res = await uploadVendorLogoAction(fd);
    setUploadingLogo(false);
    if (!res.success) {
      setMessage({ type: 'err', text: res.error || 'Logo upload failed.' });
      return;
    }
    if (res.logoUrl) setLogoUrl(res.logoUrl);
    setMessage({ type: 'ok', text: 'Brand logo updated across MKTF!' });
  }

  async function handleUpload(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setMessage(null);
    setUploading(true);

    const form = e.currentTarget;
    const formData = new FormData(form);
    const res = await uploadMarketplaceItemAction(formData);
    setUploading(false);

    if (!res.success) {
      setMessage({ type: 'err', text: res.error || 'Upload failed.' });
      return;
    }

    form.reset();
    setSelectedCount(0);
    const codes = res.itemCodes || [];
    const rangeLabel =
      codes.length > 1
        ? `${codes[0]} – ${codes[codes.length - 1]}`
        : codes[0] || '';

    setMessage({
      type: 'ok',
      text: `Published ${res.uploadedCount || 1} photo${(res.uploadedCount || 1) === 1 ? '' : 's'} to MKTF Catalogue (${rangeLabel})!`,
    });
    window.location.reload();
  }

  async function handleToggle(item: Item) {
    setBusyId(item.id);
    await toggleItemAvailabilityAction(item.id, !item.is_available);
    setBusyId(null);
    window.location.reload();
  }

  async function handleDelete(item: Item) {
    if (!confirm(`Delete ${item.item_code} (${item.title})?`)) return;
    setBusyId(item.id);
    await deleteMarketplaceItemAction(item.id);
    setBusyId(null);
    window.location.reload();
  }

  return (
    <div className="min-h-screen bg-slate-950 text-white">
      {/* Clean Vendor-Only Top Navbar */}
      <header className="sticky top-0 z-40 bg-slate-950/95 backdrop-blur border-b border-slate-800">
        <div className="max-w-6xl mx-auto px-4 md:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            {logoUrl ? (
              <img
                src={logoUrl}
                alt={vendor.business_name}
                className="w-9 h-9 rounded-xl object-cover border border-amber-400/40 bg-slate-900 shrink-0"
              />
            ) : (
              <div className="w-9 h-9 rounded-xl bg-amber-500 text-slate-950 font-black text-xs flex items-center justify-center shrink-0">
                {initials || 'MK'}
              </div>
            )}
            <div className="truncate">
              <div className="text-sm font-black text-white truncate">{vendor.business_name}</div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-amber-400">
                MKTF {isFabric ? 'Fabric Dealer' : 'Design Creator'} Portal
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <Link
              href="/catalogue"
              className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-white transition"
            >
              Public Catalogue →
            </Link>
            <Link
              href="/auth/signout?next=/login"
              className="px-3.5 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-xs font-bold text-rose-300 transition"
            >
              Sign Out
            </Link>
          </div>
        </div>
      </header>

      <div className="max-w-6xl mx-auto p-4 md:p-8 space-y-8">
        {/* Brand Identity & Logo Card */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5 bg-slate-900 border border-slate-800 rounded-2xl p-6">
          <div className="flex items-center gap-4">
            {logoUrl ? (
              <img
                src={logoUrl}
                alt={vendor.business_name}
                className="w-16 h-16 rounded-2xl object-cover border-2 border-amber-400/50 bg-slate-950 shadow-lg shrink-0"
              />
            ) : (
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-amber-400 to-amber-600 text-slate-950 font-black text-xl flex items-center justify-center shadow-lg shrink-0">
                {initials || 'MK'}
              </div>
            )}
            <div>
              <div className="flex items-center gap-2 mb-1 flex-wrap">
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase bg-amber-500/15 text-amber-400 border border-amber-500/30">
                  {isFabric ? 'Fabric Dealer' : 'Design Creator'}
                </span>
                <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase ${
                  vendor.status === 'active'
                    ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                    : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                }`}>
                  {vendor.status}
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl font-black">{vendor.business_name}</h1>
              <p className="text-xs text-slate-400">{vendor.location}</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <input
              ref={logoInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleLogoChange}
            />
            <button
              type="button"
              disabled={uploadingLogo}
              onClick={() => logoInputRef.current?.click()}
              className="px-4 py-2.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-amber-300 text-xs font-bold transition disabled:opacity-50"
            >
              {uploadingLogo ? 'Uploading Logo...' : logoUrl ? 'Change Brand Logo' : '+ Upload Brand Logo'}
            </button>
          </div>
        </div>

        {vendor.status !== 'active' ? (
          <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-6 text-center space-y-2">
            <h2 className="text-lg font-bold text-amber-300">
              {vendor.status === 'pending' ? 'Application Pending Approval' : 'Account Suspended'}
            </h2>
            <p className="text-sm text-slate-300 max-w-xl mx-auto">
              {vendor.status === 'pending'
                ? 'Master Admin is reviewing your partner profile. Once approved, you can upload your products and they will appear live in the MKTF Catalogue with automatic identification codes.'
                : 'Your partner account is currently suspended. Please contact MKTF Master HQ for assistance.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            {/* Bulk / Single Upload Form */}
            <div className="lg:col-span-1 bg-slate-900 border border-slate-800 rounded-2xl p-6 h-fit">
              <h2 className="text-lg font-black mb-1">
                {isFabric ? 'Bulk / Single Fabric Uploader' : 'Bulk / Single Design Uploader'}
              </h2>
              <p className="text-xs text-slate-400 mb-5">
                Enter the full name once and select one or multiple photos. Each photo shows that name below it and automatically receives its own{' '}
                <span className="font-mono text-amber-400">{isFabric ? 'FAB-XXXX' : 'DSN-XXXX'}</span> code.
              </p>

              {message && (
                <div className={`mb-4 p-3 rounded-xl text-xs font-semibold border ${
                  message.type === 'ok'
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                    : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                }`}>
                  {message.text}
                </div>
              )}

              <form onSubmit={handleUpload} className="space-y-4">
                <div>
                  <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1">
                    {isFabric ? 'Full Fabric Name (Applies to All Selected Photos)' : 'Full Design Name (Applies to All Selected Photos)'}
                  </label>
                  <input
                    name="title"
                    required
                    placeholder={isFabric ? 'e.g. Super 180s Italian Cashmere' : 'e.g. Royal Zaria Kaftan Cut'}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm focus:outline-none focus:border-amber-400"
                  />
                </div>

                <div>
                  <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1">Category</label>
                  <select
                    name="category"
                    required
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm focus:outline-none focus:border-amber-400"
                  >
                    {categories.map((cat) => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1">
                    {isFabric ? 'Price per Yard (₦)' : 'Design Price (₦)'}
                  </label>
                  <input
                    name="price_ngn"
                    type="number"
                    min="500"
                    step="500"
                    required
                    placeholder="e.g. 4500"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm focus:outline-none focus:border-amber-400"
                  />
                </div>

                <div>
                  <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1">
                    Select Photos (Multiple Allowed)
                  </label>
                  <input
                    name="images"
                    type="file"
                    accept="image/*"
                    multiple
                    required
                    onChange={(e) => setSelectedCount(e.target.files?.length || 0)}
                    className="w-full text-xs text-slate-300 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:bg-amber-500 file:text-slate-950 file:font-bold"
                  />
                  {selectedCount > 0 && (
                    <p className="text-[11px] text-amber-300 font-semibold mt-1.5">
                      {selectedCount} photo{selectedCount === 1 ? '' : 's'} ready — each will get its own {isFabric ? 'FAB' : 'DSN'} code.
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1">Short Note (Optional)</label>
                  <textarea
                    name="description"
                    rows={2}
                    placeholder="Quality notes, texture, or recommended yards..."
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm focus:outline-none focus:border-amber-400"
                  />
                </div>

                <button
                  type="submit"
                  disabled={uploading}
                  className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-sm transition disabled:opacity-50"
                >
                  {uploading
                    ? `Uploading ${selectedCount || ''} Photo${selectedCount === 1 ? '' : 's'}...`
                    : selectedCount > 1
                    ? `Upload Batch of ${selectedCount} Photos →`
                    : 'Publish to Catalogue →'}
                </button>
              </form>
            </div>

            {/* Uploaded Items Grid */}
            <div className="lg:col-span-2 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-black">Your Catalogue Items ({initialItems.length})</h2>
              </div>

              {initialItems.length === 0 ? (
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-10 text-center text-slate-400 text-sm">
                  No items uploaded yet. Use the uploader to publish your first {isFabric ? 'fabric' : 'design'}.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {initialItems.map((item) => (
                    <div key={item.id} className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden flex flex-col">
                      <div className="relative h-52 bg-slate-950">
                        <img src={item.image_url} alt={item.title} className="w-full h-full object-cover" />
                        <span className="absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-slate-950/90 border border-amber-400/50 text-amber-300 font-mono text-xs font-black tracking-wider">
                          {item.item_code}
                        </span>
                        <span className={`absolute top-3 right-3 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                          item.is_available ? 'bg-emerald-500 text-slate-950' : 'bg-rose-500 text-white'
                        }`}>
                          {item.is_available ? 'In Stock' : 'Sold Out'}
                        </span>
                      </div>
                      <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                        <div>
                          <div className="text-[11px] text-amber-400 font-bold uppercase">{item.category}</div>
                          <h3 className="font-bold text-white text-base">{item.title}</h3>
                          <div className="text-lg font-black text-emerald-400 mt-1">
                            ₦{item.price_ngn.toLocaleString()} <span className="text-xs font-normal text-slate-400">/ {item.unit_label.replace('per ', '')}</span>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 pt-2 border-t border-slate-800">
                          <button
                            type="button"
                            disabled={busyId === item.id}
                            onClick={() => handleToggle(item)}
                            className="flex-1 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-white transition"
                          >
                            {item.is_available ? 'Mark Sold Out' : 'Mark In Stock'}
                          </button>
                          <button
                            type="button"
                            disabled={busyId === item.id}
                            onClick={() => handleDelete(item)}
                            className="px-3 py-2 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-xs font-bold text-rose-300 transition"
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}