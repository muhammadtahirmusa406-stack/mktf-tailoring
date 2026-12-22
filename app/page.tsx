import Link from 'next/link';

export default function HomePage() {
  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Top Bar */}
      <header className="w-full max-w-6xl mx-auto px-6 py-6 flex items-center justify-between">
        <Link href="/" className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-slate-900 border border-emerald-500/40 flex items-center justify-center font-black text-emerald-400 text-xs tracking-tight">
            MK
          </div>
          <span className="font-black text-white tracking-tight text-base">MKTF Tailoring</span>
        </Link>

        <Link
          href="/login"
          className="text-xs sm:text-sm font-semibold text-slate-400 hover:text-white transition"
        >
          Login
        </Link>
      </header>

      {/* Hero */}
      <section className="flex-1 w-full max-w-3xl mx-auto px-6 flex flex-col items-center justify-center text-center pb-20">
        <h1 className="text-4xl sm:text-6xl font-black text-white tracking-tight leading-[1.08] mb-5">
          Bespoke tailoring, tracked live.
        </h1>

        <p className="text-base sm:text-lg text-slate-400 max-w-md mb-10">
          Choose your style, fabric, and design.
        </p>

        <div className="w-full max-w-sm flex flex-col sm:flex-row gap-3">
          <Link
            href="/order/new"
            className="flex-1 py-3.5 px-6 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm sm:text-base transition text-center"
          >
            Place an Order
          </Link>
          <Link
            href="/track"
            className="flex-1 py-3.5 px-6 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-white font-semibold text-sm sm:text-base transition text-center"
          >
            Track Order
          </Link>
        </div>
      </section>

      {/* Minimal Footer */}
      <footer className="w-full max-w-6xl mx-auto px-6 py-6 text-center text-xs text-slate-600">
        &copy; {new Date().getFullYear()} MKTF Tailoring
      </footer>
    </main>
  );
}
