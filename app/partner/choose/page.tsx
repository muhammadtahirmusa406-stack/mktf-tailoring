import Link from 'next/link';

export default function ChoosePartnerTrackPage() {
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
    <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-4 md:p-8">
      <div className="w-full max-w-4xl space-y-8">
        <div className="text-center space-y-2">
          <span className="inline-block px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-400 text-[11px] font-bold uppercase tracking-wider">
            Welcome to MKTF Partner Network
          </span>
          <h1 className="text-3xl font-black">How would you like to partner with MKTF?</h1>
          <p className="text-sm text-slate-400 max-w-xl mx-auto">
            Select your partner role below so we can load the right onboarding form for your business.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {tracks.map((t) => (
            <div
              key={t.title}
              className="bg-slate-900 border border-slate-800 hover:border-amber-400/60 rounded-3xl p-6 flex flex-col justify-between gap-6 transition shadow-xl"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-2xl">
                    {t.icon}
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-slate-950 border border-slate-800 text-[10px] font-bold uppercase text-slate-300">
                    {t.badge}
                  </span>
                </div>
                <h2 className="text-lg font-black text-white">{t.title}</h2>
                <p className="text-xs text-slate-400 leading-relaxed">{t.desc}</p>
              </div>

              <Link
                href={t.href}
                className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs text-center transition"
              >
                {t.cta}
              </Link>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}