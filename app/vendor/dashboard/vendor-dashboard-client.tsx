'use client';

import React, { useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMobileBackOverlay, useMobileBackState } from '@/hooks/use-mobile-back-nav';
import { getGridDensity } from '@/lib/ui/grid-density';
import {
  uploadMarketplaceItemAction,
  toggleItemAvailabilityAction,
  deleteMarketplaceItemAction,
  uploadVendorLogoAction,
  bulkUpdateMarketplaceItemsAction,
  bulkDeleteMarketplaceItemsAction,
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
const DESIGN_CATEGORIES = [
  'Kaftan Embroidery',
  'Babban Riga Motif',
  'Agbada Royal Set',
  'Senator Chest & Neck',
  'Two-Piece Pattern',
  'Hausa Cap (Hula)',
  'Other Design',
];
const GARMENT_OPTIONS = ['Kaftan', 'Babban Riga', 'Agbada', 'Senator', 'Two-Piece', 'Kids Wear'];
const STITCH_STYLES = [
  'Heavy Gold Tinko',
  'Computerized Silk Stitch',
  'Hand-Woven Zaria',
  'Minimalist Tone-on-Tone',
  'Silver & Royal Thread',
];

export default function VendorDashboardClient({ vendor, items: initialItems }: { vendor: Vendor; items: Item[] }) {
  const isFabric = vendor.partner_type === 'fabric_dealer';
  const categories = isFabric ? FABRIC_CATEGORIES : DESIGN_CATEGORIES;
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressTriggeredRef = useRef(false);

  const router = useRouter();
  const [logoUrl, setLogoUrl] = useState<string | null>(vendor.logo_url || null);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [selectedCount, setSelectedCount] = useState(0);
  const [selectedCategory, setSelectedCategory] = useState<string>(categories[0] || '');
  const [customCategory, setCustomCategory] = useState<string>('');
  const isOtherCategory = selectedCategory === 'Other Fabric' || selectedCategory === 'Other Design';

  // Design-specific upload metadata state
  const [selectedGarments, setSelectedGarments] = useState<string[]>(['Kaftan']);
  const [stitchStyle, setStitchStyle] = useState<string>(STITCH_STYLES[0]);
  const [turnaroundDays, setTurnaroundDays] = useState<string>('3');

  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Bulk selection & category filter state
  const [activeCategory, setActiveCategory] = useState<string>('All');
  const [selectionMode, setSelectionMode] = useState(false);
  useMobileBackState(activeCategory, setActiveCategory, 'All', 'vendor-cat-filter');
  useMobileBackOverlay(selectionMode, () => { setSelectedIds([]); setSelectionMode(false); }, 'vendor-selection-mode');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);

  const initials = vendor.business_name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('');

  const availableCategories = useMemo(() => {
    const used = Array.from(new Set(initialItems.map((i) => i.category).filter(Boolean)));
    return ['All', ...used];
  }, [initialItems]);

  const visibleItems = useMemo(() => {
    if (activeCategory === 'All') return initialItems;
    return initialItems.filter((i) => i.category === activeCategory);
  }, [initialItems, activeCategory]);

  const density = getGridDensity(visibleItems.length);

  const allVisibleSelected =
    visibleItems.length > 0 && visibleItems.every((i) => selectedIds.includes(i.id));

  function toggleGarment(garment: string) {
    setSelectedGarments((prev) =>
      prev.includes(garment)
        ? prev.length > 1
          ? prev.filter((g) => g !== garment)
          : prev
        : [...prev, garment]
    );
  }

  function toggleSelect(id: string) {
    setSelectedIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      if (next.length > 0 && !selectionMode) setSelectionMode(true);
      return next;
    });
  }

  function handleSelectAllVisible() {
    if (allVisibleSelected) {
      setSelectedIds([]);
    } else {
      setSelectionMode(true);
      setSelectedIds(visibleItems.map((i) => i.id));
    }
  }

  function clearSelection() {
    setSelectedIds([]);
    setSelectionMode(false);
  }

  function handleTouchStart(id: string) {
    longPressTriggeredRef.current = false;
    if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
    longPressTimerRef.current = setTimeout(() => {
      longPressTriggeredRef.current = true;
      setSelectionMode(true);
      setSelectedIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        try {
          navigator.vibrate(25);
        } catch {}
      }
    }, 450);
  }

  function handleTouchEndOrMove() {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  }

  async function handleBulkAvailability(isAvailable: boolean) {
    if (selectedIds.length === 0) return;
    setBulkBusy(true);
    setMessage(null);
    const res = await bulkUpdateMarketplaceItemsAction(selectedIds, isAvailable);
    setBulkBusy(false);
    if (!res.success) {
      setMessage({ type: 'err', text: res.error || 'Bulk update failed.' });
      return;
    }
    setSelectedIds([]);
    router.refresh();
  }

  async function handleBulkDelete() {
    if (selectedIds.length === 0) return;
    if (!confirm(`Delete ${selectedIds.length} selected item${selectedIds.length === 1 ? '' : 's'} permanently?`)) return;
    setBulkBusy(true);
    setMessage(null);
    const res = await bulkDeleteMarketplaceItemsAction(selectedIds);
    setBulkBusy(false);
    if (!res.success) {
      setMessage({ type: 'err', text: res.error || 'Bulk delete failed.' });
      return;
    }
    setSelectedIds([]);
    router.refresh();
  }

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
    if (isOtherCategory) {
      const cleanedCustom = customCategory.trim();
      if (!cleanedCustom) {
        setUploading(false);
        setMessage({ type: 'err', text: `Please type the ${isFabric ? 'fabric' : 'design'} category name.` });
        return;
      }
      formData.set('category', cleanedCustom);
    }

    if (!isFabric) {
      formData.set('compatible_garments', selectedGarments.join(', '));
      formData.set('stitch_style', stitchStyle);
      formData.set('turnaround_days', turnaroundDays);
    }

    const res = await uploadMarketplaceItemAction(formData);
    setUploading(false);

    if (!res.success) {
      setMessage({ type: 'err', text: res.error || 'Upload failed.' });
      return;
    }

    form.reset();
    setSelectedCount(0);
    setSelectedCategory(categories[0] || '');
    setCustomCategory('');
    setSelectedGarments(['Kaftan']);
    setStitchStyle(STITCH_STYLES[0]);
    setTurnaroundDays('3');

    const codes = res.itemCodes || [];
    const rangeLabel =
      codes.length > 1
        ? `${codes[0]} – ${codes[codes.length - 1]}`
        : codes[0] || '';

    setMessage({
      type: 'ok',
      text: `Published ${res.uploadedCount || 1} ${isFabric ? 'fabric photo' : 'design'}${(res.uploadedCount || 1) === 1 ? '' : 's'} to MKTF Catalogue (${rangeLabel})!`,
    });
    router.refresh();
  }

  async function handleToggle(item: Item) {
    setBusyId(item.id);
    await toggleItemAvailabilityAction(item.id, !item.is_available);
    setBusyId(null);
    router.refresh();
  }

  async function handleDelete(item: Item) {
    if (!confirm(`Delete ${item.item_code} (${item.title})?`)) return;
    setBusyId(item.id);
    await deleteMarketplaceItemAction(item.id);
    setBusyId(null);
    router.refresh();
  }

  return (
    <div className="min-h-screen bg-[#121212] text-white pb-24">
      <div className="max-w-6xl mx-auto p-4 md:p-8 space-y-8">
        {/* Brand Identity & Logo Card */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5 bg-[#181818] border border-neutral-800/80 rounded-2xl p-6">
          <div className="flex items-center gap-4">
            {logoUrl ? (
              <img
                src={logoUrl}
                alt={vendor.business_name}
                className="w-16 h-16 rounded-2xl object-cover border-2 border-neutral-700 bg-[#121212] shadow-lg shrink-0"
              />
            ) : (
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-amber-400 to-amber-600 text-neutral-950 font-semibold tracking-tight text-xl flex items-center justify-center shadow-lg shrink-0">
                {initials || 'MK'}
              </div>
            )}
            <div>
              <div className="flex items-center gap-2 mb-1 flex-wrap">
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase bg-amber-500/15 text-neutral-400 border border-neutral-700">
                  {isFabric ? 'Fabric Dealer' : 'Design Creator'}
                </span>
                <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase ${
                  vendor.status === 'active'
                    ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                    : 'bg-amber-500/15 text-neutral-200 border border-neutral-700'
                }`}>
                  {vendor.status}
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl font-semibold tracking-tight">{vendor.business_name}</h1>
              <p className="text-xs text-neutral-400">{vendor.location}</p>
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
              className="px-4 py-2.5 rounded-xl bg-[#222222] hover:bg-[#2c2c2c] border border-neutral-700/80 text-neutral-200 text-xs font-bold transition disabled:opacity-50"
            >
              {uploadingLogo ? 'Uploading Logo...' : logoUrl ? 'Change Brand Logo' : '+ Upload Brand Logo'}
            </button>
          </div>
        </div>

        {vendor.status !== 'active' ? (
          <div className="bg-amber-500/10 border border-neutral-700 rounded-2xl p-6 text-center space-y-2">
            <h2 className="text-lg font-bold text-neutral-200">
              {vendor.status === 'pending' ? 'Application Pending Approval' : 'Account Suspended'}
            </h2>
            <p className="text-sm text-neutral-300 max-w-xl mx-auto">
              {vendor.status === 'pending'
                ? 'Master Admin is reviewing your partner profile. Once approved, you can upload your products and they will appear live in the MKTF Catalogue with automatic identification codes.'
                : 'Your partner account is currently suspended. Please contact MKTF Master HQ for assistance.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            {/* Bulk / Single Upload Form */}
            <div className="lg:col-span-1 bg-[#181818] border border-neutral-800/80 rounded-2xl p-6 h-fit">
              <h2 className="text-lg font-semibold tracking-tight mb-1">
                {isFabric ? 'Bulk / Single Fabric Uploader' : 'Embroidery & Design Uploader'}
              </h2>
              <p className="text-xs text-neutral-400 mb-5">
                {isFabric ? (
                  <>
                    Enter the full name once and select one or multiple photos. Each photo shows that name below it and automatically receives its own{' '}
                    <span className="font-mono text-neutral-400">FAB-XXXX</span> code.
                  </>
                ) : (
                  <>
                    Publish embroidery patterns, chest motifs, or full royal cuts. Each uploaded artwork receives its own{' '}
                    <span className="font-mono text-amber-300">DSN-XXXX</span> code and earns automatic royalties per order.
                  </>
                )}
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
                  <label className="block text-[10px] uppercase font-bold text-neutral-400 mb-1">
                    {isFabric ? 'Full Fabric Name (Applies to All Selected Photos)' : 'Design / Pattern Title'}
                  </label>
                  <input
                    name="title"
                    required
                    placeholder={isFabric ? 'e.g. Super 180s Italian Cashmere' : 'e.g. Zaria Imperial Chest & Neck Tinko'}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#121212] border border-neutral-800/80 text-white text-sm focus:outline-none focus:border-neutral-500"
                  />
                </div>

                <div>
                  <label className="block text-[10px] uppercase font-bold text-neutral-400 mb-1">
                    {isFabric ? 'Fabric Category' : 'Design Style Category'}
                  </label>
                  <select
                    name="category"
                    required
                    value={selectedCategory}
                    onChange={(e) => {
                      setSelectedCategory(e.target.value);
                      if (e.target.value !== 'Other Fabric' && e.target.value !== 'Other Design') {
                        setCustomCategory('');
                      }
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#121212] border border-neutral-800/80 text-white text-sm focus:outline-none focus:border-neutral-500"
                  >
                    {categories.map((cat) => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>

                  {isOtherCategory && (
                    <div className="mt-2.5">
                      <label className="block text-[10px] uppercase font-bold text-neutral-400 mb-1">
                        {isFabric ? 'Specify Fabric Category Name' : 'Specify Design Category Name'}
                      </label>
                      <input
                        type="text"
                        required
                        value={customCategory}
                        onChange={(e) => setCustomCategory(e.target.value)}
                        placeholder={isFabric ? 'e.g. Brocade, Velvet, Kampala, Swiss Voile...' : 'e.g. Jalabiya Motif, Royal Cape, Sleeve Trim...'}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#121212] border border-neutral-600 text-white text-sm focus:outline-none focus:border-neutral-500"
                      />
                    </div>
                  )}
                </div>

                {/* Design-Creator Specific Specs */}
                {!isFabric && (
                  <>
                    <div>
                      <label className="block text-[10px] uppercase font-bold text-neutral-400 mb-1.5">
                        Compatible Garments
                      </label>
                      <div className="flex flex-wrap gap-1.5">
                        {GARMENT_OPTIONS.map((garment) => {
                          const active = selectedGarments.includes(garment);
                          return (
                            <button
                              key={garment}
                              type="button"
                              onClick={() => toggleGarment(garment)}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition border cursor-pointer ${
                                active
                                  ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                                  : 'bg-[#121212] border-neutral-800 text-neutral-400 hover:text-neutral-200'
                              }`}
                            >
                              {active ? '✓ ' : ''}{garment}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[10px] uppercase font-bold text-neutral-400 mb-1">
                          Stitch / Thread Style
                        </label>
                        <select
                          value={stitchStyle}
                          onChange={(e) => setStitchStyle(e.target.value)}
                          className="w-full px-3 py-2.5 rounded-xl bg-[#121212] border border-neutral-800/80 text-white text-xs focus:outline-none focus:border-neutral-500"
                        >
                          {STITCH_STYLES.map((st) => (
                            <option key={st} value={st}>{st}</option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[10px] uppercase font-bold text-neutral-400 mb-1">
                          Est. Stitch Days
                        </label>
                        <select
                          value={turnaroundDays}
                          onChange={(e) => setTurnaroundDays(e.target.value)}
                          className="w-full px-3 py-2.5 rounded-xl bg-[#121212] border border-neutral-800/80 text-white text-xs focus:outline-none focus:border-neutral-500"
                        >
                          {['1', '2', '3', '4', '5', '7'].map((d) => (
                            <option key={d} value={d}>{d} Day{d === '1' ? '' : 's'}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </>
                )}

                <div>
                  <label className="block text-[10px] uppercase font-bold text-neutral-400 mb-1">
                    {isFabric ? 'Price per Yard (₦)' : 'Design License / Embroidery Fee (₦)'}
                  </label>
                  <input
                    name="price_ngn"
                    type="number"
                    min="500"
                    step="500"
                    required
                    placeholder={isFabric ? 'e.g. 4500' : 'e.g. 12000'}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#121212] border border-neutral-800/80 text-white text-sm focus:outline-none focus:border-neutral-500"
                  />
                </div>

                <div>
                  <label className="block text-[10px] uppercase font-bold text-neutral-400 mb-1">
                    {isFabric ? 'Select Fabric Photos (Multiple Allowed)' : 'Upload Design Artwork / Sample Photos'}
                  </label>
                  <input
                    name="images"
                    type="file"
                    accept="image/*"
                    multiple
                    required
                    onChange={(e) => setSelectedCount(e.target.files?.length || 0)}
                    className="w-full text-xs text-neutral-300 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:bg-amber-500 file:text-neutral-950 file:font-bold"
                  />
                  {selectedCount > 0 && (
                    <p className="text-[11px] text-neutral-200 font-semibold mt-1.5">
                      {selectedCount} photo{selectedCount === 1 ? '' : 's'} ready • each will get its own {isFabric ? 'FAB' : 'DSN'} code.
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-[10px] uppercase font-bold text-neutral-400 mb-1">
                    {isFabric ? 'Short Note (Optional)' : 'Tailor & Embroidery Placement Notes (Optional)'}
                  </label>
                  <textarea
                    name="description"
                    rows={2}
                    placeholder={
                      isFabric
                        ? 'Quality notes, texture, or recommended yards...'
                        : 'Thread color codes, chest width placement, collar trim notes...'
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#121212] border border-neutral-800/80 text-white text-sm focus:outline-none focus:border-neutral-500"
                  />
                </div>

                <button
                  type="submit"
                  disabled={uploading}
                  className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-neutral-950 font-semibold tracking-tight text-sm transition disabled:opacity-50"
                >
                  {uploading
                    ? `Uploading ${selectedCount || ''} ${isFabric ? 'Photo' : 'Design'}${selectedCount === 1 ? '' : 's'}...`
                    : selectedCount > 1
                    ? `Upload Batch of ${selectedCount} ${isFabric ? 'Photos' : 'Designs'} →`
                    : isFabric
                    ? 'Publish Fabric to Catalogue →'
                    : 'Publish Design to Catalogue →'}
                </button>
              </form>
            </div>

            {/* Uploaded Items Grid + Bulk Controls */}
            <div className="lg:col-span-2 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold tracking-tight">
                    {isFabric ? 'Your Fabric Catalogue' : 'Your Design Catalogue'} ({visibleItems.length})
                  </h2>
                  <p className="text-[11px] text-neutral-400">
                    Tip: Long-press on phone or click &ldquo;Select Multiple&rdquo; on PC to bulk {isFabric ? 'mark sold out' : 'pause'} or delete.
                  </p>
                </div>

                {visibleItems.length > 0 && (
                  <div className="flex items-center gap-2">
                    {selectionMode ? (
                      <>
                        <button
                          type="button"
                          onClick={handleSelectAllVisible}
                          className="px-3 py-1.5 rounded-lg bg-[#222222] hover:bg-[#2c2c2c] text-xs font-bold text-neutral-200 transition"
                        >
                          {allVisibleSelected ? 'Deselect All' : `Select All (${visibleItems.length})`}
                        </button>
                        <button
                          type="button"
                          onClick={clearSelection}
                          className="px-3 py-1.5 rounded-lg bg-[#222222] hover:bg-[#2c2c2c] text-xs font-bold text-neutral-300 transition"
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setSelectionMode(true)}
                        className="px-3.5 py-1.5 rounded-lg bg-[#222222] hover:bg-[#2c2c2c] border border-neutral-700/80 text-xs font-bold text-white transition"
                      >
                        Select Multiple
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Category Filter Pills */}
              {availableCategories.length > 2 && (
                <div className="flex flex-wrap gap-2">
                  {availableCategories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setActiveCategory(cat)}
                      className={`px-3 py-1 rounded-full text-xs font-bold transition ${
                        activeCategory === cat
                          ? 'bg-[#ededed] text-[#121212]'
                          : 'bg-[#181818] border border-neutral-800/80 text-neutral-300 hover:border-neutral-600'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              )}

              {visibleItems.length === 0 ? (
                <div className="bg-[#181818] border border-neutral-800/80 rounded-2xl p-10 text-center text-neutral-400 text-sm">
                  No items uploaded yet. Use the uploader to publish your first {isFabric ? 'fabric' : 'design'}.
                </div>
              ) : (
                <div className="grid select-none" style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${density.minCardWidth}, 1fr))`, gap: density.gap }}>
                  {visibleItems.map((item) => {
                    const isSelected = selectedIds.includes(item.id);
                    return (
                      <div
                        key={item.id}
                        onTouchStart={() => handleTouchStart(item.id)}
                        onTouchEnd={handleTouchEndOrMove}
                        onTouchMove={handleTouchEndOrMove}
                        onClick={(e) => {
                          if (longPressTriggeredRef.current) {
                            longPressTriggeredRef.current = false;
                            return;
                          }
                          if (selectionMode || e.ctrlKey || e.metaKey) {
                            e.preventDefault();
                            toggleSelect(item.id);
                          }
                        }}
                        className={`bg-[#181818] rounded-2xl overflow-hidden flex flex-col transition cursor-pointer ${
                          isSelected
                            ? 'border-2 border-amber-400 ring-2 ring-amber-400/25'
                            : 'border border-neutral-800/80 hover:border-neutral-700/80'
                        }`}
                      >
                        <div className="relative bg-[#121212]" style={{ height: density.imageHeight }}>
                          <img src={item.image_url} alt={item.title} loading="lazy" className="w-full h-full object-cover" />

                          {/* Selection Checkbox */}
                          <button
                            type="button"
                            aria-label={`Select ${item.item_code}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleSelect(item.id);
                            }}
                            className={`absolute bottom-3 right-3 w-7 h-7 rounded-lg flex items-center justify-center font-semibold tracking-tight text-xs transition border ${
                              isSelected
                                ? 'bg-[#ededed] text-[#121212] border-amber-300 shadow-lg'
                                : selectionMode
                                ? 'bg-[#121212]/85 text-neutral-300 border-neutral-500'
                                : 'bg-[#121212]/60 text-transparent hover:text-neutral-300 border-neutral-600/70'
                            }`}
                          >
                            ✓
                          </button>

                          <span className="absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-[#121212]/90 border border-neutral-700 text-neutral-200 font-mono text-xs font-semibold tracking-wider">
                            {item.item_code}
                          </span>
                          <span className={`absolute top-3 right-3 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                            item.is_available ? 'bg-emerald-500 text-neutral-950' : 'bg-rose-500 text-white'
                          }`}>
                            {item.is_available
                              ? isFabric
                                ? 'In Stock'
                                : 'Available'
                              : isFabric
                              ? 'Sold Out'
                              : 'Paused'}
                          </span>
                        </div>
                        <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                          <div>
                            <div className="text-[11px] text-neutral-400 font-bold uppercase">{item.category}</div>
                            <h3 className="font-bold text-white text-base">{item.title}</h3>
                            <div className="text-lg font-semibold tracking-tight text-[#ededed] mt-1">
                              ₦{item.price_ngn.toLocaleString()}{' '}
                              <span className="text-xs font-normal text-neutral-400">
                                / {item.unit_label.replace('per ', '')}
                              </span>
                            </div>
                            {!isFabric && item.description && (
                              <p className="text-[11px] text-amber-300/90 mt-1.5 line-clamp-2 leading-relaxed">
                                {item.description}
                              </p>
                            )}
                          </div>
                          {!selectionMode && (
                            <div className="flex items-center gap-2 pt-2 border-t border-neutral-800/80">
                              <button
                                type="button"
                                disabled={busyId === item.id}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleToggle(item);
                                }}
                                className="flex-1 py-2 rounded-lg bg-[#222222] hover:bg-[#2c2c2c] text-xs font-bold text-white transition"
                              >
                                {item.is_available
                                  ? isFabric
                                    ? 'Mark Sold Out'
                                    : 'Pause Design'
                                  : isFabric
                                  ? 'Mark In Stock'
                                  : 'Activate Design'}
                              </button>
                              <button
                                type="button"
                                disabled={busyId === item.id}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDelete(item);
                                }}
                                className="px-3 py-2 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-xs font-bold text-rose-300 transition"
                              >
                                Delete
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Sticky Bulk Action Bar */}
      {selectedIds.length > 0 && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 w-[94%] max-w-2xl bg-[#181818]/95 backdrop-blur border border-neutral-700 rounded-2xl shadow-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="px-2.5 py-1 rounded-lg bg-[#ededed] text-[#121212] font-semibold tracking-tight text-xs">
              {selectedIds.length} Selected
            </span>
            <button
              type="button"
              onClick={clearSelection}
              className="text-xs font-bold text-neutral-400 hover:text-white"
            >
              Clear
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => handleBulkAvailability(false)}
              className="px-3.5 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-neutral-700 text-neutral-200 text-xs font-bold transition disabled:opacity-50"
            >
              {bulkBusy ? 'Updating...' : isFabric ? 'Mark Sold Out' : 'Pause Selected'}
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => handleBulkAvailability(true)}
              className="px-3.5 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-300 text-xs font-bold transition disabled:opacity-50"
            >
              {isFabric ? 'Mark In Stock' : 'Activate Selected'}
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={handleBulkDelete}
              className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition disabled:opacity-50"
            >
              Delete ({selectedIds.length})
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
