'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState, useEffect } from 'react';
import { createBrowserClient } from '@supabase/ssr';
import {
  LayoutDashboard,
  Package,
  MessageSquare,
  GraduationCap,
  Store,
  Palette,
  Scissors,
  Plus,
  Keyboard,
  LogOut,
  ArrowUpRight,
  MapPin,
  Sparkles,
  Layers,
} from 'lucide-react';

export default function Navbar({ role }: { role?: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const [sidebarHovered, setSidebarHovered] = useState(false);
  const [shopName, setShopName] = useState<string>('');

  useEffect(() => {
    async function loadShopIdentity() {
      try {
        const supabase = createBrowserClient(
          process.env.NEXT_PUBLIC_SUPABASE_URL!,
          process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
        );
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;

        const metaBranch = user.user_metadata?.branch_name;
        const { data: profile } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', user.id)
          .maybeSingle();

        const rawName = metaBranch || profile?.shop_name || profile?.full_name || '';

        if (rawName) {
          let cleanName = rawName.replace(/Artisan/gi, '').trim();
          if (!cleanName.toLowerCase().startsWith('mktf')) {
            cleanName = 'MKTF ' + cleanName;
          }
          setShopName(cleanName);
        }
      } catch (err) {
        console.error('Failed to load shop name:', err);
      }
    }

    loadShopIdentity();
  }, [pathname]);

  const handleSignOut = async () => {
    try {
      const supabase = createBrowserClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
      );
      await supabase.auth.signOut();
      router.push('/login');
      router.refresh();
    } catch {
      window.location.href = '/login';
    }
  };

  const currentPath = pathname || '';

  // 0. Hide navbar on auth routes
  const isAuthRoute =
    currentPath === '/login' ||
    currentPath.startsWith('/login') ||
    currentPath === '/staff/login' ||
    currentPath.startsWith('/staff/login') ||
    currentPath === '/staff/register' ||
    currentPath.startsWith('/staff/register');

  if (
    isAuthRoute ||
    currentPath.startsWith('/partner/choose') ||
    currentPath.startsWith('/vendor') ||
    currentPath.startsWith('/catalogue')
  ) {
    return null;
  }

  // 1. Customer-Facing Routes
  const isCustomerRoute =
    currentPath.startsWith('/order') ||
    currentPath.startsWith('/track') ||
    currentPath.startsWith('/contact') ||
    role === 'customer';

  if (isCustomerRoute) {
    return (
      <header className="bg-[#0f172a] border-b border-slate-800 text-white sticky top-0 z-50">
        <div className="w-full px-4 sm:px-6 h-16 flex items-center justify-between gap-2 overflow-x-hidden">
          <Link href="/order/new" className="flex items-center gap-3 group">
            <div className="w-9 h-9 rounded-lg bg-amber-500 flex items-center justify-center font-semibold text-slate-950 text-xs tracking-wider">
              MKTF
            </div>
            <div>
              <span className="font-semibold tracking-tight text-white block text-sm leading-tight">
                MKTF Tailoring
              </span>
              <span className="text-[11px] text-slate-400 font-normal">
                Bespoke Atelier
              </span>
            </div>
          </Link>

          <nav className="flex items-center gap-1.5 sm:gap-2 text-xs sm:text-sm font-medium">
            <Link
              href="/order/new"
              className={`px-3 py-1.5 rounded-lg transition whitespace-nowrap flex items-center gap-1.5 ${
                currentPath.startsWith('/order')
                  ? 'bg-white/10 text-white border border-white/15'
                  : 'text-slate-300 hover:text-white hover:bg-white/5'
              }`}
            >
              <Sparkles className="w-4 h-4 shrink-0" strokeWidth={1.75} />
              <span>Design Order</span>
            </Link>

            <Link
              href="/track"
              className={`px-3 py-1.5 rounded-lg transition whitespace-nowrap flex items-center gap-1.5 ${
                currentPath.startsWith('/track')
                  ? 'bg-white/10 text-white border border-white/15'
                  : 'text-slate-300 hover:text-white hover:bg-white/5'
              }`}
            >
              <MapPin className="w-4 h-4 shrink-0" strokeWidth={1.75} />
              <span>Track Order</span>
            </Link>

            <Link
              href="/contact"
              className="ml-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-medium transition flex items-center gap-1.5 whitespace-nowrap text-xs"
            >
              <MessageSquare className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
              <span>Atelier Help</span>
            </Link>
          </nav>
        </div>
      </header>
    );
  }

  // 2. Child Shop / Artisan / Staff Routes (Matte Charcoal)
  const isArtisanRoute =
    currentPath.startsWith('/staff') ||
    currentPath.startsWith('/shop') ||
    currentPath.startsWith('/partner') ||
    role === 'child_shop';

  if (isArtisanRoute && !currentPath.startsWith('/admin')) {
    return (
      <header className="bg-[#121212] border-b border-neutral-800 text-[#ededed] sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <Link href="/shop/dashboard" className="flex items-center gap-3 group">
            <div className="w-9 h-9 rounded-lg bg-[#222222] border border-neutral-700 flex items-center justify-center text-neutral-200">
              <Scissors className="w-4 h-4" strokeWidth={1.75} />
            </div>
            <div>
              <span className="font-medium tracking-tight text-[#ededed] block text-sm leading-tight">
                MKTF Branch Workshop
              </span>
              <span className="text-[11px] text-neutral-400 font-normal">
                Artisan Terminal
              </span>
            </div>
          </Link>

          <nav className="flex items-center gap-1.5 sm:gap-2 text-xs sm:text-sm font-medium">
            <Link
              href="/staff/branch-floor"
              className={`px-3 py-1.5 rounded-lg transition whitespace-nowrap flex items-center gap-1.5 ${
                currentPath === '/staff/branch-floor' || currentPath.startsWith('/shop')
                  ? 'bg-[#222222] text-[#ededed] border border-neutral-700/80'
                  : 'text-neutral-400 hover:text-[#ededed] hover:bg-[#1c1c1c]'
              }`}
            >
              <Layers className="w-4 h-4 shrink-0" strokeWidth={1.75} />
              <span>Active Floor Queue</span>
            </Link>

            <Link
              href="/staff/school-projects"
              className={`px-3 py-1.5 rounded-lg transition whitespace-nowrap flex items-center gap-1.5 ${
                currentPath.startsWith('/staff/school-projects')
                  ? 'bg-[#222222] text-[#ededed] border border-neutral-700/80'
                  : 'text-neutral-400 hover:text-[#ededed] hover:bg-[#1c1c1c]'
              }`}
            >
              <GraduationCap className="w-4 h-4 shrink-0" strokeWidth={1.75} />
              <span>School Projects</span>
            </Link>

            <Link
              href={`/contact?role=child_shop&name=${encodeURIComponent(shopName || 'MKTF Child Shop')}`}
              className="px-3 py-1.5 rounded-lg bg-[#222222] hover:bg-[#2c2c2c] border border-neutral-700/80 text-[#ededed] font-medium transition flex items-center gap-1.5 whitespace-nowrap text-xs"
            >
              <MessageSquare className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
              <span>Support Desk</span>
            </Link>
          </nav>
        </div>
      </header>
    );
  }

  // 3. Master Atelier Hub (Admin Only) — Matte Charcoal Top Bar + Supabase-Style Hover Rail
  const primaryTopLinks = [
    { href: '/admin', label: 'Dashboard', Icon: LayoutDashboard },
    { href: '/admin/orders', label: 'Workshop Orders', Icon: Package },
    { href: '/admin/support', label: 'Support Inbox', Icon: MessageSquare },
  ];

  const sideRailLinks = [
    { href: '/admin', label: 'Dashboard', Icon: LayoutDashboard },
    { href: '/admin/orders', label: 'Workshop Orders', Icon: Package },
    { href: '/admin/support', label: 'Support Inbox', Icon: MessageSquare },
    { href: '/admin/school-projects', label: 'School Projects', Icon: GraduationCap },
    { href: '/admin/shops', label: 'Child Shops', Icon: Store },
    { href: '/admin/catalog', label: 'Catalog', Icon: Palette },
    { href: '/staff/branch-floor', label: 'Artisan Floor', Icon: Scissors },
  ];

  if (
    pathname?.startsWith('/vendor') ||
    pathname?.startsWith('/catalogue') ||
    pathname?.startsWith('/partner/choose')
  ) {
    return null;
  }

  return (
    <>
      <header className="bg-[#121212] border-b border-neutral-800 text-[#ededed] sticky top-0 z-50">
        <div className="w-full px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <Link href="/admin" className="flex items-center gap-3 group shrink-0">
            <div className="w-9 h-9 rounded-lg bg-amber-500 flex items-center justify-center font-semibold text-neutral-950 text-xs tracking-wider shrink-0">
              MKTF
            </div>
            <div className="whitespace-nowrap">
              <span className="font-medium tracking-tight text-[#ededed] block text-sm leading-tight">
                MKTF Tailoring
              </span>
              <span className="text-[11px] text-neutral-400 font-normal block">
                Master Atelier Hub
              </span>
            </div>
          </Link>

          <nav className="flex items-center gap-1.5 text-xs sm:text-sm font-medium shrink-0">
            {primaryTopLinks.map(({ href, label, Icon }) => {
              const isActive =
                currentPath === href ||
                (href !== '/admin' && currentPath.startsWith(href));
              return (
                <Link
                  key={href}
                  href={href}
                  className={`px-3 py-1.5 rounded-lg transition whitespace-nowrap flex items-center gap-2 ${
                    isActive
                      ? 'bg-[#222222] text-[#ededed] border border-neutral-700/80'
                      : 'text-neutral-400 hover:text-[#ededed] hover:bg-[#1c1c1c]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                  <span className="hidden md:inline">{label}</span>
                </Link>
              );
            })}

            <Link
              href="/order/new"
              className="ml-1.5 px-3 py-1.5 rounded-lg bg-[#ededed] hover:bg-white text-[#121212] font-medium transition flex items-center gap-1 whitespace-nowrap text-xs"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
              <span>Intake Form</span>
              <ArrowUpRight className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
            </Link>
          </nav>
        </div>
      </header>

      {/* Supabase-Style Collapsible Left Sidebar Rail (Expands on Cursor Hover) */}
      <aside
        onMouseEnter={() => setSidebarHovered(true)}
        onMouseLeave={() => setSidebarHovered(false)}
        aria-label="Admin Atelier Navigation Rail"
        className={`fixed top-16 left-0 bottom-0 z-40 hidden sm:flex flex-col justify-between bg-[#121212]/95 backdrop-blur-md border-r border-neutral-800 transition-all duration-200 ease-out overflow-hidden ${
          sidebarHovered ? 'w-56' : 'w-14'
        }`}
      >
        <div className="py-3 px-2 space-y-1">
          {sideRailLinks.map(({ href, label, Icon }) => {
            const isActive =
              currentPath === href ||
              (href !== '/admin' && currentPath.startsWith(href));
            return (
              <Link
                key={href}
                href={href}
                className={`flex items-center gap-3 px-2.5 py-2.5 rounded-lg text-xs font-medium transition whitespace-nowrap ${
                  isActive
                    ? 'bg-[#222222] text-[#ededed] border border-neutral-700/80'
                    : 'text-neutral-400 hover:text-[#ededed] hover:bg-[#1c1c1c]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                <span
                  className={`transition-opacity duration-150 ${
                    sidebarHovered ? 'opacity-100' : 'opacity-0 pointer-events-none'
                  }`}
                >
                  {label}
                </span>
              </Link>
            );
          })}
        </div>

        <div className="py-3 px-2 border-t border-neutral-800 space-y-1">
          <Link
            href="/order/new"
            title="New Intake Form"
            className="flex items-center gap-3 px-2.5 py-2.5 rounded-lg text-xs font-medium text-neutral-300 hover:text-[#ededed] hover:bg-[#1c1c1c] transition whitespace-nowrap"
          >
            <Plus className="w-4 h-4 shrink-0" strokeWidth={1.75} />
            <span
              className={`transition-opacity duration-150 ${
                sidebarHovered ? 'opacity-100' : 'opacity-0 pointer-events-none'
              }`}
            >
              New Intake Form
            </span>
          </Link>

          <button
            type="button"
            onClick={() => window.dispatchEvent(new Event('mktf:open-keymap'))}
            title="Keyboard Shortcuts (?)"
            className="w-full flex items-center gap-3 px-2.5 py-2.5 rounded-lg text-xs font-medium text-neutral-400 hover:text-[#ededed] hover:bg-[#1c1c1c] transition whitespace-nowrap cursor-pointer"
          >
            <Keyboard className="w-4 h-4 shrink-0" strokeWidth={1.75} />
            <span
              className={`transition-opacity duration-150 ${
                sidebarHovered ? 'opacity-100' : 'opacity-0 pointer-events-none'
              }`}
            >
              Keymap &amp; Shortcuts
            </span>
          </button>

          <button
            type="button"
            onClick={handleSignOut}
            title="Sign Out"
            className="w-full flex items-center gap-3 px-2.5 py-2.5 rounded-lg text-xs font-medium text-rose-400 hover:bg-rose-500/10 transition whitespace-nowrap cursor-pointer"
          >
            <LogOut className="w-4 h-4 shrink-0" strokeWidth={1.75} />
            <span
              className={`transition-opacity duration-150 ${
                sidebarHovered ? 'opacity-100' : 'opacity-0 pointer-events-none'
              }`}
            >
              Sign Out
            </span>
          </button>
        </div>
      </aside>
    </>
  );
}