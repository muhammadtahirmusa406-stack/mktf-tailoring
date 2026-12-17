import Link from 'next/link';

export default function HomePage() {
  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Top Bar */}
      <header className="w-full max-w-6xl mx-auto px-5 py-5 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-slate-900 border border-emerald-500/40 flex items-center justify-center font-black text-emerald-400 text-sm tracking-tight">
            MK
          </div>
          <div>
            <p className="font-black text-white leading-none tracking-tight">MKTF Tailoring</p>
            <p className="text-[11px] text-slate-400 mt-0.5">Bespoke Fashion &amp; Multi-Branch Atelier</p>
          </div>
        </div>

        <Link
          href="/login"
          className="text-xs sm:text-sm font-bold text-slate-300 hover:text-white border border-slate-700 hover:border-slate-500 px-3.5 py-2 rounded-xl transition"
        >
          Staff / Partner Login
        </Link>
      </header>

      {/* Hero Section */}
      <section className="flex-1 w-full max-w-4xl mx-auto px-5 flex flex-col items-center justify-center text-center py-14 sm:py-20">
        <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-[11px] font-bold uppercase tracking-widest mb-6">
          No Account Required for Customers
        </span>

        <h1 className="text-4xl sm:text-6xl font-black text-white tracking-tight leading-[1.08] mb-5">
          Order bespoke outfits &amp; track every stitch live.
        </h1>

        <p className="text-base sm:text-lg text-slate-400 max-w-2xl mb-10 leading-relaxed">
          Choose your style, embroidery design, and fabric across any of our three branches. Pay securely online with Paystack and get instant order updates—no login needed.
        </p>

        {/* Primary Guest CTAs */}
        <div className="w-full max-w-md flex flex-col sm:flex-row gap-3.5">
          <Link
            href="/order/new"
            className="flex-1 py-4 px-6 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-base shadow-lg shadow-emerald-500/20 transition text-center"
          >
            Place an Order
          </Link>
          <Link
            href="/track"
            className="flex-1 py-4 px-6 rounded-2xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-white font-bold text-base transition text-center"
          >
            Track Order
          </Link>
        </div>

        {/* Single App Info Strip */}
        <div className="mt-14 grid grid-cols-1 sm:grid-cols-3 gap-4 w-full text-left">
          <div className="p-5 rounded-2xl bg-slate-900/70 border border-slate-800">
            <p className="text-emerald-400 font-black text-sm mb-1">1. Instant Ordering</p>
            <p className="text-xs text-slate-400 leading-relaxed">
              Customers place standard or custom design orders directly without creating an account.
            </p>
          </div>
          <div className="p-5 rounded-2xl bg-slate-900/70 border border-slate-800">
            <p className="text-emerald-400 font-black text-sm mb-1">2. All 3 Branches, One App</p>
            <p className="text-xs text-slate-400 leading-relaxed">
              Staff, branch managers, and fabric partners sign in with one login and go straight to their dashboard.
            </p>
          </div>
          <div className="p-5 rounded-2xl bg-slate-900/70 border border-slate-800">
            <p className="text-emerald-400 font-black text-sm mb-1">3. Install Like an App</p>
            <p className="text-xs text-slate-400 leading-relaxed">
              Use it in your browser or tap &ldquo;Add to Home Screen&rdquo; on Android &amp; iPhone for a full app experience.
            </p>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="w-full max-w-6xl mx-auto px-5 py-6 border-t border-slate-900 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
        <p>&copy; {new Date().getFullYear()} MKTF Tailoring. All rights reserved.</p>
        <Link href="/login" className="hover:text-slate-300 transition">
          Approved Branch &amp; Partner Portal &rarr;
        </Link>
      </footer>
    </main>
  );
}
