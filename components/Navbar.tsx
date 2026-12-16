'use client';

import Link from 'next/link';
import { NotificationBellButton } from '@/components/notifications/NotificationBellButton';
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
  Menu,
  X,
} from 'lucide-react';

export default function Navbar({ role }: { role?: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const [sidebarHovered, setSidebarHovered] = useState(false);
  const [adminMobileMenuOpen, setAdminMobileMenuOpen] = useState(false);
  const [isPcDevice, setIsPcDevice] = useState(false);
  const [shortcutPrefix, setShortcutPrefix] = useState('');

  useEffect(() => {
    const checkPc = () => {
      const isMobileUa = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile/i.test(
        navigator.userAgent || ''
      );
      const hasFinePointer =
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(hover: hover) and (pointer: fine)').matches;
      const pc = !isMobileUa && hasFinePointer && window.innerWidth >= 768;
      setIsPcDevice(pc);
      if (pc) {
        const isMac = /Mac|iPod|iPhone|iPad/i.test(navigator.platform || navigator.userAgent || '');
        setShortcutPrefix(isMac ? '⌥' : 'Alt+');
      } else {
        setShortcutPrefix('');
      }
    };
    checkPc();
    window.addEventListener('resize', checkPc);
    return () => window.removeEventListener('resize', checkPc);
  }, []);
  const [shopName, setShopName] = useState<string>('');
  const [authState, setAuthState] = useState<{
    checked: boolean;
    isAuthenticated: boolean;
    resolvedRole: string;
    hasActiveBranch: boolean;
  }>({
    checked: false,
    isAuthenticated: false,
    resolvedRole: (role || '').toLowerCase(),
    hasActiveBranch: false,
  });

  useEffect(() => {
    let active = true;

    async function loadIdentity() {
      try {
        const supabase = createBrowserClient(
          process.env.NEXT_PUBLIC_SUPABASE_URL!,
          process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
        );
        const {
          data: { user },
        } = await supabase.auth.getUser();

        if (!user) {
          if (active) {
            setAuthState({
              checked: true,
              isAuthenticated: false,
              resolvedRole: '',
              hasActiveBranch: false,
            });
          }
          return;
        }

        const metaBranch = user.user_metadata?.branch_name;
        const [{ data: profile }, { data: ownedShop }] = await Promise.all([
          supabase.from('profiles').select('*').eq('id', user.id).maybeSingle(),
          supabase
            .from('child_shops')
            .select('id, name, status')
            .eq('owner_profile_id', user.id)
            .eq('status', 'active')
            .maybeSingle(),
        ]);

        const rawName =
          ownedShop?.name || metaBranch || profile?.shop_name || profile?.full_name || '';

        if (rawName && active) {
          let cleanName = rawName.replace(/Artisan/gi, '').trim();
          if (!cleanName.toLowerCase().startsWith('mktf')) {
            cleanName = 'MKTF ' + cleanName;
          }
          setShopName(cleanName);
        }

        const dbRole = (profile?.role || role || '').toLowerCase();
        const isBranchActive = Boolean(ownedShop?.id || profile?.child_shop_id);

        if (active) {
          setAuthState({
            checked: true,
            isAuthenticated: true,
            resolvedRole: dbRole,
            hasActiveBranch: isBranchActive,
          });
        }
      } catch (err) {
        console.error('Failed to load user identity:', err);
        if (active) {
          setAuthState((prev) => ({ ...prev, checked: true }));
        }
      }
    }

    loadIdentity();
    return () => {
      active = false;
    };
  }, [pathname, role]);

  const handleSignOut = async (redirectTo = '/login') => {
    try {
      const supabase = createBrowserClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
      );
      await supabase.auth.signOut();
      router.push(redirectTo);
      router.refresh();
    } catch {
      window.location.href = redirectTo;
    }
  };

  const currentPath = pathname || '';

  // 0. Hide navbar completely on auth, onboarding, vendor, and public catalogue routes
  const isAuthOrStandaloneRoute =
    currentPath === '/login' ||
    currentPath.startsWith('/login') ||
    currentPath === '/staff/login' ||
    currentPath.startsWith('/staff/login') ||
    currentPath === '/staff/register' ||
    currentPath.startsWith('/staff/register') ||
    currentPath.startsWith('/partner/choose') ||
    currentPath.startsWith('/partner/apply') ||
    currentPath.startsWith('/partner/status') ||
    currentPath.startsWith('/vendor') ||
    currentPath.startsWith('/catalogue');

  if (isAuthOrStandaloneRoute) {
    return null;
  }

  // 1. Customer-Facing Routes
  const isCustomerRoute =
    currentPath === '/' ||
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
            <NotificationBellButton />
          </nav>
        </div>
      </header>
    );
  }

  // Wait until auth & role check resolves before rendering any internal dashboard navigation
  if (!authState.checked || !authState.isAuthenticated) {
    return null;
  }

  const resolvedRole = authState.resolvedRole;
  const isAdmin = resolvedRole === 'admin' || resolvedRole === 'master_admin';
  const isStaff =
    resolvedRole === 'tailor' ||
    resolvedRole === 'child_shop' ||
    resolvedRole === 'staff';

  // 2. Child Shop / Artisan / Staff Routes (Matte Charcoal)
  const isArtisanRoute =
    currentPath.startsWith('/staff') ||
    currentPath.startsWith('/shop');

  if (isArtisanRoute && !currentPath.startsWith('/admin')) {
    // Do not expose workshop navigation unless user is an admin or an active branch staff member
    if (!isAdmin && (!isStaff || !authState.hasActiveBranch)) {
      return null;
    }

    return (
      <header className="bg-[#121212] border-b border-neutral-800 text-[#ededed] sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          <Link href="/shop/dashboard" className="flex items-center gap-3 group shrink-0">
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

          <nav className="flex items-center gap-1.5 sm:gap-2 text-xs sm:text-sm font-medium overflow-x-auto">
            <Link
              href="/shop/dashboard"
              className={`px-3 py-1.5 rounded-lg transition whitespace-nowrap flex items-center gap-1.5 ${
                currentPath.startsWith('/shop') || currentPath === '/staff/branch-floor'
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

            <button
              type="button"
              onClick={() => handleSignOut('/staff/login')}
              className="px-3 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 font-semibold transition flex items-center gap-1.5 whitespace-nowrap text-xs cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
              <span>Sign Out</span>
            </button>
            <NotificationBellButton />
          </nav>
        </div>
      </header>
    );
  }

  // 3. Master Atelier Hub (Strictly Admin Only — Sidebar Rail on Desktop, Slide-Over Drawer on Mobile)
  if (!isAdmin || !currentPath.startsWith('/admin')) {
    return null;
  }

  const sideRailLinks = [
    { href: '/admin', label: 'Dashboard', Icon: LayoutDashboard },
    { href: '/admin/orders', label: 'Workshop Orders', Icon: Package },
    { href: '/admin/support', label: 'Support & Negotiations', Icon: MessageSquare },
    { href: '/admin/school-projects', label: 'School Projects', Icon: GraduationCap },
    { href: '/admin/shops', label: 'Child Shops', Icon: Store },
    { href: '/admin/catalog', label: 'Catalog', Icon: Palette },
    { href: '/shop/dashboard', label: 'Artisan Floor', Icon: Scissors },
  ];

  return (
    <>
      {/* Minimal Brand-Only Top Header (Zero Duplicate Buttons — All Navigation Lives in Sidebar) */}
      <header className="bg-[#121212]/95 backdrop-blur-md border-b border-neutral-800 text-[#ededed] sticky top-0 z-50 pt-[env(safe-area-inset-top)]">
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

          <div className="flex items-center gap-2">
            <NotificationBellButton />
          {/* Mobile Drawer Trigger (Android & Apple iOS/iPadOS) */}
          <button
            type="button"
            onClick={() => setAdminMobileMenuOpen(true)}
            aria-label="Open admin navigation menu"
            className="sm:hidden p-2.5 min-w-[44px] min-h-[44px] rounded-xl bg-[#1c1c1c] active:bg-[#282828] border border-neutral-800 text-neutral-200 flex items-center justify-center cursor-pointer"
          >
            <Menu className="w-5 h-5" strokeWidth={1.75} />
          </button>
          </div>
        </div>
      </header>

      {/* Mobile Slide-Over Sidebar Drawer (Android & Apple Safe-Area Support) */}
      {adminMobileMenuOpen && (
        <div className="fixed inset-0 z-50 sm:hidden flex">
          <div
            onClick={() => setAdminMobileMenuOpen(false)}
            className="fixed inset-0 bg-black/75 backdrop-blur-xs"
          />
          <aside className="relative z-10 w-72 max-w-[82vw] h-[100dvh] bg-[#141414] border-r border-neutral-800 flex flex-col justify-between pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
            <div className="overflow-y-auto">
              <div className="h-16 px-4 border-b border-neutral-800 flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-amber-400">
                  Master Atelier Menu
                </span>
                <button
                  type="button"
                  onClick={() => setAdminMobileMenuOpen(false)}
                  aria-label="Close admin menu"
                  className="p-2 min-w-[40px] min-h-[40px] rounded-lg bg-[#222222] text-neutral-300 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-3 space-y-1">
                {sideRailLinks.map(({ href, label, Icon }) => {
                  const isActive =
                    currentPath === href ||
                    (href !== '/admin' && currentPath.startsWith(href));
                  return (
                    <Link
                      key={href}
                      href={href}
                      onClick={() => setAdminMobileMenuOpen(false)}
                      className={`flex items-center gap-3 px-3 py-3 min-h-[44px] rounded-xl text-xs font-medium transition ${
                        isActive
                          ? 'bg-[#222222] text-[#ededed] border border-neutral-700/80'
                          : 'text-neutral-300 hover:bg-[#1c1c1c]'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                      <span>{label}</span>
                    </Link>
                  );
                })}
              </div>
            </div>

            <div className="p-3 border-t border-neutral-800 space-y-1">
              <Link
                href="/order/new"
                onClick={() => setAdminMobileMenuOpen(false)}
                className="flex items-center gap-3 px-3 py-3 min-h-[44px] rounded-xl text-xs font-medium text-neutral-200 hover:bg-[#1c1c1c]"
              >
                <Plus className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                <span>New Intake Form</span>
              </Link>

              <button
                type="button"
                onClick={() => handleSignOut('/login')}
                className="w-full flex items-center gap-3 px-3 py-3 min-h-[44px] rounded-xl text-xs font-semibold text-rose-400 hover:bg-rose-500/10 cursor-pointer"
              >
                <LogOut className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                <span>Sign Out</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Supabase-Style Collapsible Left Sidebar Rail (Expands on Cursor Hover with PC Shortcut Hints) */}
      <aside
        onMouseEnter={() => setSidebarHovered(true)}
        onMouseLeave={() => setSidebarHovered(false)}
        aria-label="Admin Atelier Navigation Rail"
        className={`fixed top-16 left-0 bottom-0 z-40 hidden sm:flex flex-col justify-between bg-[#121212]/95 backdrop-blur-md border-r border-neutral-800 transition-all duration-200 ease-out overflow-hidden ${
          sidebarHovered ? 'w-64' : 'w-14'
        }`}
      >
        <div className="py-3 px-2 space-y-1">
          {sideRailLinks.map(({ href, label, Icon }, idx) => {
            const isActive =
              currentPath === href ||
              (href !== '/admin' && currentPath.startsWith(href));
            const shortcutTag = isPcDevice && shortcutPrefix ? `${shortcutPrefix}${idx + 1}` : '';
            const hoverTooltip = shortcutTag ? `${label} (${shortcutTag})` : label;
            return (
              <Link
                key={href}
                href={href}
                title={hoverTooltip}
                aria-label={hoverTooltip}
                className={`group/item flex items-center justify-between gap-2 px-2.5 py-2.5 rounded-lg text-xs font-medium transition whitespace-nowrap ${
                  isActive
                    ? 'bg-[#222222] text-[#ededed] border border-neutral-700/80'
                    : 'text-neutral-400 hover:text-[#ededed] hover:bg-[#1c1c1c]'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                  <span
                    className={`transition-opacity duration-150 truncate ${
                      sidebarHovered ? 'opacity-100' : 'opacity-0 pointer-events-none'
                    }`}
                  >
                    {label}
                  </span>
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

          {isPcDevice && (
            <button
              type="button"
              onClick={() => window.dispatchEvent(new Event('mktf:open-keymap'))}
              title="Keymap & Shortcuts (?)"
              aria-label="Keymap & Shortcuts (?)"
              className="group/item w-full hidden md:flex items-center justify-between gap-2 px-2.5 py-2.5 rounded-lg text-xs font-medium text-neutral-400 hover:text-[#ededed] hover:bg-[#1c1c1c] transition whitespace-nowrap cursor-pointer"
            >
              <span className="flex items-center gap-3 min-w-0">
                <Keyboard className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                <span
                  className={`transition-opacity duration-150 truncate ${
                    sidebarHovered ? 'opacity-100' : 'opacity-0 pointer-events-none'
                  }`}
                >
                  Keymap &amp; Shortcuts
                </span>
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => handleSignOut('/login')}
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
