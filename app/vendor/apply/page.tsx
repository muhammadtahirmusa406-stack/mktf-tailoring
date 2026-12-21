'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { applyVendorPartnerAction } from '../actions';

function VendorApplyForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialType = searchParams?.get('type') === 'design_creator' ? 'design_creator' : 'fabric_dealer';

  const [partnerType, setPartnerType] = useState<'fabric_dealer' | 'design_creator'>(initialType);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');
    setLoading(true);
    const formData = new FormData(e.currentTarget);
    formData.set('partner_type', partnerType);

    const res = await applyVendorPartnerAction(formData);
    setLoading(false);
    if (!res.success) {
      setError(res.error || 'Application failed.');
      return;
    }
    router.push('/vendor/dashboard');
  }

  return (
    <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-slate-900 border border-slate-800 rounded-3xl p-8 shadow-2xl">
        <div className="text-center mb-6">
          <span className="inline-block px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-400 text-[11px] font-bold uppercase tracking-wider mb-3">
            MKTF Partner Network
          </span>
          <h1 className="text-2xl font-black">Register as Fabric Dealer or Design Creator</h1>
          <p className="text-xs text-slate-400 mt-1">
            Display your materials or designs in the MKTF Catalogue with automatic product codes.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-6">
          <button
            type="button"
            onClick={() => setPartnerType('fabric_dealer')}
            className={`p-3 rounded-xl border text-left transition ${
              partnerType === 'fabric_dealer'
                ? 'bg-amber-500/15 border-amber-400 text-white'
                : 'bg-slate-950 border-slate-800 text-slate-400'
            }`}
          >
            <div className="font-bold text-sm">Fabric Dealer</div>
            <div className="text-[11px] text-slate-400 mt-0.5">Price per yard • Auto FAB-XXXX</div>
          </button>
          <button
            type="button"
            onClick={() => setPartnerType('design_creator')}
            className={`p-3 rounded-xl border text-left transition ${
              partnerType === 'design_creator'
                ? 'bg-amber-500/15 border-amber-400 text-white'
                : 'bg-slate-950 border-slate-800 text-slate-400'
            }`}
          >
            <div className="font-bold text-sm">Design Creator</div>
            <div className="text-[11px] text-slate-400 mt-0.5">Original styles • Auto DSN-XXXX</div>
          </button>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs font-semibold">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1">Business / Brand Name</label>
            <input
              name="business_name"
              required
              placeholder={partnerType === 'fabric_dealer' ? 'e.g. Kano Royal Fabrics' : 'e.g. Arewa Couture Designs'}
              className="w-full px-4 py-3 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm focus:outline-none focus:border-amber-400"
            />
          </div>
          <div>
            <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1">WhatsApp / Phone Number</label>
            <input
              name="phone"
              required
              placeholder="e.g. 0803 123 4567"
              className="w-full px-4 py-3 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm focus:outline-none focus:border-amber-400"
            />
          </div>
          <div>
            <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1">Market / City Location</label>
            <input
              name="location"
              required
              placeholder="e.g. Kantin Kwari, Kano"
              className="w-full px-4 py-3 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm focus:outline-none focus:border-amber-400"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-sm transition disabled:opacity-50"
          >
            {loading ? 'Submitting...' : 'Submit Partner Application →'}
          </button>
        </form>

        <div className="mt-5 text-center text-xs text-slate-400">
          <Link href="/partner/choose" className="text-amber-400 font-bold hover:underline">
            ← Change partner role
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function VendorApplyPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-950 flex items-center justify-center text-slate-400 text-sm">Loading application...</div>}>
      <VendorApplyForm />
    </Suspense>
  );
}