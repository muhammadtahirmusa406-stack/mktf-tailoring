'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { loginStaffAction } from '../actions';

export default function StaffLoginPage() {
  const router = useRouter();
  const [errorMsg, setErrorMsg] = useState('');
  const [showRegisterChoice, setShowRegisterChoice] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMsg('');
    setShowRegisterChoice(false);
    setIsLoading(true);

    const formData = new FormData(e.currentTarget);
    const res = await loginStaffAction(formData);

    setIsLoading(false);

    if (!res.success) {
      setErrorMsg(res.error || 'Login failed');
      setShowRegisterChoice(Boolean(res.unregistered));
      return;
    }

    router.push(res.redirectTo || '/shop/dashboard');
  };

  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4 font-sans text-white">
      <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-3xl p-8 shadow-2xl">
        <div className="text-center mb-6">
          <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-400 mx-auto mb-3 flex items-center justify-center text-sm font-black">
            MKTF
          </div>
          <h1 className="text-2xl font-black">Workshop &amp; Partner Login</h1>
          <p className="text-xs text-slate-400 mt-1">
            Child Shops, Vendors &amp; Master Admin Portal
          </p>
        </div>

        {errorMsg && (
          <div className="mb-5 p-4 bg-rose-500/10 border border-rose-500/30 rounded-2xl text-xs text-rose-300 font-semibold space-y-3">
            <p className="text-center">{errorMsg}</p>

            {showRegisterChoice && (
              <div className="pt-2 border-t border-rose-500/20 space-y-2">
                <p className="text-[11px] text-slate-300 text-center font-bold">
                  Choose which account type you want to register:
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <Link
                    href="/login?mode=signup"
                    className="py-2.5 px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs text-center transition"
                  >
                    Child Shop / Vendor →
                  </Link>
                  <Link
                    href="/staff/register"
                    className="py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-sky-300 font-black text-xs text-center transition"
                  >
                    Branch w/ HQ Key →
                  </Link>
                </div>
              </div>
            )}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1">
              Registered Email
            </label>
            <input
              name="email"
              type="email"
              required
              placeholder="e.g. kano-branch@mktf.com"
              className="w-full px-4 py-3 rounded-xl border border-slate-800 bg-slate-950 text-white text-sm focus:outline-none focus:border-amber-400"
            />
          </div>

          <div>
            <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1">
              Password
            </label>
            <input
              name="password"
              type="password"
              required
              placeholder="••••••••"
              className="w-full px-4 py-3 rounded-xl border border-slate-800 bg-slate-950 text-white text-sm focus:outline-none focus:border-amber-400"
            />
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="w-full py-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-sm transition disabled:opacity-50"
          >
            {isLoading ? 'Verifying...' : 'Sign In →'}
          </button>
        </form>

        <div className="mt-6 pt-4 border-t border-slate-800 text-center space-y-2 text-xs text-slate-400">
          <div>
            New partner?{' '}
            <Link href="/login?mode=signup" className="text-amber-400 font-bold hover:underline">
              Register Child Shop or Vendor
            </Link>
          </div>
          <div>
            Have an HQ Branch Key?{' '}
            <Link href="/staff/register" className="text-sky-400 font-bold hover:underline">
              Register with Access Key
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
