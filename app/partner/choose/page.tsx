import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export default async function ChoosePartnerTrackPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) {
    const [{ data: vendor }, { data: shop }, { data: profile }] = await Promise.all([
      supabase
        .from('vendor_partners')
        .select('id, status, partner_type')
        .eq('owner_profile_id', user.id)
        .maybeSingle(),
      supabase
        .from('child_shops')
        .select('id, status')
        .eq('owner_profile_id', user.id)
        .maybeSingle(),
      supabase
        .from('profiles')
        .select('role, child_shop_id')
        .eq('id', user.id)
        .maybeSingle(),
    ]);

    if (vendor?.status === 'active') {
      redirect('/vendor/dashboard');
    }

    if (shop?.status === 'active') {
      redirect('/shop/dashboard');
    }

    const role = String(profile?.role || '').toLowerCase();
    if ((role === 'child_shop' || role === 'tailor' || role === 'staff') && profile?.child_shop_id) {
      redirect('/shop/dashboard');
    }
  }
  const tracks = [
    {
      title: 'Branch Workshop (Child Shop)',
      badge: 'Production Partner',
      icon: '✂️',
      desc: 'Receive overflow cutting and sewing orders from MKTF Master HQ and manage your branch floor queue.',
      href: '/partner/apply',
      cta: 'Apply as Branch Workshop →',
    },
    {
      title: 'Fabric Dealer',
      badge: 'Marketplace Vendor',
      icon: '🧵',
      desc: 'Upload your available fabrics in bulk with your price per yard and automatic FAB-XXXX identification codes.',
      href: '/vendor/apply?type=fabric_dealer',
      cta: 'Apply as Fabric Dealer →',
    },
    {
      title: 'Design Creator',
      badge: 'Marketplace Vendor',
      icon: '🎨',
      desc: 'Showcase your original Kaftan, Agbada, or embroidery designs in the MKTF Catalogue with automatic DSN-XXXX codes.',
      href: '/vendor/apply?type=design_creator',
      cta: 'Apply as Design Creator →',
    },
  ];

  return (
    <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-4 sm:p-6 lg:p-8 overflow-x-hidden">
      <div className="w-full max-w-5xl mx-auto space-y-6 sm:space-y-8">
        <div className="text-center space-y-2.5 px-1">
          <span className="inline-block px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-400 text-[11px] font-bold uppercase tracking-wider">
            Welcome to MKTF Partner Network
          </span>
          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight break-words">
            How would you like to partner with MKTF?
          </h1>
          <p className="text-sm sm:text-base text-slate-400 max-w-xl mx-auto leading-relaxed">
            Select your partner role below so we can load the right onboarding form for your business.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5 lg:gap-6">
          {tracks.map((t) => (
            <div
              key={t.title}
              className="min-w-0 bg-slate-900 border border-slate-800 hover:border-amber-400/60 rounded-3xl p-5 sm:p-6 flex flex-col justify-between gap-6 transition shadow-xl"
            >
              <div className="space-y-3 min-w-0">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <span className="w-12 h-12 shrink-0 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-2xl">
                    {t.icon}
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-slate-950 border border-slate-800 text-[10px] font-bold uppercase text-slate-300 whitespace-nowrap">
                    {t.badge}
                  </span>
                </div>
                <h2 className="text-lg font-black text-white break-words">{t.title}</h2>
                <p className="text-xs sm:text-sm text-slate-400 leading-relaxed break-words">{t.desc}</p>
              </div>

              <Link
                href={t.href}
                className="w-full min-h-[44px] px-4 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs sm:text-sm text-center flex items-center justify-center transition"
              >
                {t.cta}
              </Link>
            </div>
          ))}
        </div>

        <p className="flex flex-wrap items-center justify-center gap-1 text-center text-sm text-slate-400 pt-2">
          <span>Already a verified partner?</span>
          <Link
            href="/login"
            className="inline-flex items-center min-h-[44px] px-2.5 py-2 rounded-lg text-amber-400 hover:text-amber-300 font-bold transition"
          >
            Log in →
          </Link>
        </p>
      </div>
    </div>
  );
}