'use client';

import { FormEvent, useState, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { loginWorkshopUserAction } from './actions';
import { getSafeRedirectPath } from '@/lib/security/safe-redirect';

type PartnerTrack = 'child_shop' | 'fabric_dealer' | 'design_creator';

const TRACK_ROUTES: Record<PartnerTrack, string> = {
  child_shop: '/partner/apply',
  fabric_dealer: '/vendor/apply?type=fabric_dealer',
  design_creator: '/vendor/apply?type=design_creator',
};

function LoginForm() {
  const searchParams = useSearchParams();
  const explicitNext = searchParams?.get('next') ?? null;
  const initialMode = searchParams?.get('mode') === 'signup' ? 'signup' : 'signin';

  const [mode, setMode] = useState<'signin' | 'signup'>(initialMode);
  const [selectedTrack, setSelectedTrack] = useState<PartnerTrack>('child_shop');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [showRegisterChoice, setShowRegisterChoice] = useState(false);
  const [loading, setLoading] = useState(false);
  const [needsConfirmation, setNeedsConfirmation] = useState(false);
  const [registeredEmail, setRegisteredEmail] = useState('');

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setShowRegisterChoice(false);
    setLoading(true);

    const supabase = createClient();

    if (mode === 'signup') {
      const targetOnboarding = TRACK_ROUTES[selectedTrack];
      const redirectDestination =
        typeof window !== 'undefined'
          ? `${window.location.origin}/auth/callback?next=${encodeURIComponent(targetOnboarding)}`
          : undefined;

      const { data, error: signUpError } = await supabase.auth.signUp({
        email: email.trim().toLowerCase(),
        password,
        options: {
          emailRedirectTo: redirectDestination,
          data: {
            full_name: fullName.trim() || undefined,
            intended_track: selectedTrack,
          },
        },
      });

      if (signUpError) {
        setError(signUpError.message);
        setLoading(false);
        return;
      }

      if (data?.user && (!data.session || data.user.identities?.length === 0)) {
        setRegisteredEmail(email.trim().toLowerCase());
        setNeedsConfirmation(true);
        setLoading(false);
        return;
      }

      if (data.user) {
        await supabase.from('profiles').upsert({
          id: data.user.id,
          full_name: fullName.trim() || 'MKTF Partner',
          email: data.user.email?.toLowerCase(),
          role: 'customer',
          is_active: true,
        });
        window.location.href = targetOnboarding;
      }
    } else {
      const res = await loginWorkshopUserAction(email, password);
      if (!res.success) {
        setError(res.error || 'Invalid login credentials.');
        setShowRegisterChoice(Boolean('unregistered' in res && res.unregistered));
        setLoading(false);
        return;
      }
      const safeNext = explicitNext ? getSafeRedirectPath(explicitNext, '') : '';
      window.location.href = safeNext || res.redirectTo || '/partner/choose';
    }
  }

  const startSignupWithTrack = (track: PartnerTrack) => {
    setSelectedTrack(track);
    setMode('signup');
    setError('');
    setShowRegisterChoice(false);
  };

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-8 shadow-2xl">
        <div className="text-center mb-6">
          <div className="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-400 flex items-center justify-center mx-auto text-sm font-black mb-3">
            MKTF
          </div>
          <h1 className="text-2xl font-black text-white">
            {mode === 'signin' ? 'Sign In to MKTF Portal' : 'Create Partner Account'}
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            {mode === 'signin'
              ? 'Registered Child Shops, Vendors & Admin Atelier'
              : 'Choose whether you are registering a Child Shop or a Vendor business'}
          </p>
        </div>

        {error && (
          <div className="mb-4 p-4 bg-rose-500/10 border border-rose-500/30 rounded-2xl text-xs text-rose-300 font-semibold space-y-3">
            <p className="text-center">{error}</p>

            {showRegisterChoice && (
              <div className="pt-2 border-t border-rose-500/20 space-y-2">
                <p className="text-[11px] text-slate-300 text-center font-bold">
                  Choose what you want to register for:
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => startSignupWithTrack('child_shop')}
                    className="py-2.5 px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs transition text-center"
                  >
                    Register Child Shop →
                  </button>
                  <button
                    type="button"
                    onClick={() => startSignupWithTrack('fabric_dealer')}
                    className="py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-amber-400/50 text-amber-300 font-black text-xs transition text-center"
                  >
                    Register as Vendor →
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {needsConfirmation ? (
          <div className="p-4 bg-emerald-500/10 border border-emerald-500/20 rounded-xl text-xs text-emerald-300 text-center space-y-2">
            <p className="font-bold">Check your email!</p>
            <p>
              We sent a confirmation link to{' '}
              <span className="font-mono text-white">{registeredEmail}</span>. Click it to continue your{' '}
              <span className="text-white font-bold">
                {selectedTrack === 'child_shop' ? 'Child Shop' : 'Vendor'}
              </span>{' '}
              application.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'signup' && (
              <>
                <div>
                  <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1.5">
                    1. Select Registration Type *
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedTrack('child_shop')}
                      className={`p-2.5 rounded-xl border text-left transition ${
                        selectedTrack === 'child_shop'
                          ? 'bg-amber-500/15 border-amber-400 text-white'
                          : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
                      }`}
                    >
                      <div className="font-bold text-xs">Child Shop</div>
                      <div className="text-[10px] text-slate-400 mt-0.5">Sewing Branch</div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSelectedTrack('fabric_dealer')}
                      className={`p-2.5 rounded-xl border text-left transition ${
                        selectedTrack === 'fabric_dealer'
                          ? 'bg-amber-500/15 border-amber-400 text-white'
                          : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
                      }`}
                    >
                      <div className="font-bold text-xs">Fabric Dealer</div>
                      <div className="text-[10px] text-slate-400 mt-0.5">Vendor (FAB)</div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSelectedTrack('design_creator')}
                      className={`p-2.5 rounded-xl border text-left transition ${
                        selectedTrack === 'design_creator'
                          ? 'bg-amber-500/15 border-amber-400 text-white'
                          : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
                      }`}
                    >
                      <div className="font-bold text-xs">Designer</div>
                      <div className="text-[10px] text-slate-400 mt-0.5">Vendor (DSN)</div>
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1">
                    2. Owner / Contact Full Name *
                  </label>
                  <input
                    suppressHydrationWarning
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full px-4 py-3 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm focus:outline-none focus:border-amber-400"
                    placeholder="Full Name"
                  />
                </div>
              </>
            )}

            <div>
              <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1">
                Email Address
              </label>
              <input
                suppressHydrationWarning
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-4 py-3 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm focus:outline-none focus:border-amber-400"
                placeholder="name@example.com"
              />
            </div>

            <div>
              <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1">
                Password
              </label>
              <input
                suppressHydrationWarning
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-4 py-3 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm focus:outline-none focus:border-amber-400"
                placeholder="••••••••"
              />
            </div>

            <button
              suppressHydrationWarning
              type="submit"
              disabled={loading}
              className="w-full py-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-sm transition shadow-lg disabled:opacity-50 mt-2"
            >
              {loading
                ? 'Authenticating...'
                : mode === 'signin'
                ? 'Sign In →'
                : selectedTrack === 'child_shop'
                ? 'Continue to Child Shop Form →'
                : 'Continue to Vendor Form →'}
            </button>
          </form>
        )}

        <div className="mt-6 pt-4 border-t border-slate-800/80 text-center space-y-2">
          <button
            type="button"
            onClick={() => {
              setMode(mode === 'signin' ? 'signup' : 'signin');
              setError('');
              setShowRegisterChoice(false);
            }}
            className="text-xs text-amber-400/90 hover:text-amber-300 font-semibold"
          >
            {mode === 'signin'
              ? "Don't have an account? Register Child Shop or Vendor"
              : 'Already registered? Sign In'}
          </button>

          {mode === 'signin' && (
            <div>
              <Link
                href="/partner/choose"
                className="text-[11px] text-slate-400 hover:text-slate-200 underline"
              >
                Compare Child Shop vs. Vendor registration tracks
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-950 flex items-center justify-center text-slate-400 text-sm">
          Loading login portal...
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
