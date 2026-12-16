'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { NotificationBellButton } from '@/components/notifications/NotificationBellButton';
import { useRouter } from 'next/navigation';
import { useMobileBackOverlay, useMobileBackState } from '@/hooks/use-mobile-back-nav';
import { createBrowserClient } from '@supabase/ssr';
import {
  Store,
  Package,
  Landmark,
  ExternalLink,
  LogOut,
  PlusCircle,
  Menu,
  X,
} from 'lucide-react';
import PayoutDispatchPanel from './payout-dispatch-panel';
import VendorDashboardClient from './vendor-dashboard-client';

type VendorTab = 'catalog' | 'dispatch' | 'payout';

export default function VendorShellClient({
  vendor,
  items,
  dispatchOrders,
}: {
  vendor: any;
  items: any[];
  dispatchOrders: any[];
}) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<VendorTab>('catalog');
  const [sidebarHovered, setSidebarHovered] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  useMobileBackOverlay(mobileMenuOpen, () => setMobileMenuOpen(false), 'vendor-mobile-drawer');
  useMobileBackState(activeTab, setActiveTab, 'catalog', 'vendor-tab');
  const [shortcutPrefix, setShortcutPrefix] = useState<string>('');

  useEffect(() => {
    const isMobileUa = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile/i.test(
      navigator.userAgent || ''
    );
    const hasFinePointer =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    const isPc = !isMobileUa && hasFinePointer && window.innerWidth >= 768;
    if (!isPc) return;

    const isMac = /Mac|iPod|iPhone|iPad/i.test(navigator.platform || navigator.userAgent || '');
    setShortcutPrefix(isMac ? '⌘/⌥' : 'Alt+');

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (['input', 'textarea', 'select'].includes(target.tagName.toLowerCase()) ||
          target.isContentEditable);

      // Alt + 1 / 2 / 3 to switch Vendor Dashboard tabs on PC
      if (e.altKey && !e.ctrlKey && !e.metaKey) {
        if (e.key === '1') {
          e.preventDefault();
          setActiveTab('catalog');
          return;
        }
        if (e.key === '2') {
          e.preventDefault();
          setActiveTab('dispatch');
          return;
        }
        if (e.key === '3') {
          e.preventDefault();
          setActiveTab('payout');
          return;
        }
      }

      // 'N' (when not typing) jumps to Storefront & focuses the Fabric/Design Name input
      if (!isTyping && !e.altKey && !e.ctrlKey && !e.metaKey && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        setActiveTab('catalog');
        requestAnimationFrame(() => {
          const titleInput = document.querySelector<HTMLInputElement>('main form input[name="title"]');
          titleInput?.focus();
        });
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const pendingDispatchCount = (dispatchOrders || []).filter(
    (o: any) => o.fabric_handover_status !== 'confirmed'
  ).length;

  const isDesignCreator = vendor?.partner_type === 'design_creator';
  const isBankVerified = Boolean(vendor?.paystack_recipient_code);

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

  const navItems: Array<{
    id: VendorTab;
    label: string;
    shortLabel: string;
    shortcutNum: string;
    Icon: any;
    badge?: string | number;
    badgeTone?: 'amber' | 'emerald' | 'rose' | 'neutral';
  }> = [
    {
      id: 'catalog',
      label: 'Storefront & Catalog',
      shortLabel: 'Storefront',
      shortcutNum: '1',
      Icon: Store,
      badge: items.length,
      badgeTone: 'neutral',
    },
    {
      id: 'dispatch',
      label: isDesignCreator ? 'Design Orders & Royalties' : 'Fabric Orders & Dispatch',
      shortLabel: isDesignCreator ? 'Royalties' : 'Dispatch',
      shortcutNum: '2',
      Icon: Package,
      badge: pendingDispatchCount,
      badgeTone: pendingDispatchCount > 0 ? 'amber' : 'neutral',
    },
    {
      id: 'payout',
      label: 'Automated Payout Account',
      shortLabel: 'Payouts',
      shortcutNum: '3',
      Icon: Landmark,
      badge: isBankVerified ? 'Verified' : 'Setup',
      badgeTone: isBankVerified ? 'emerald' : 'rose',
    },
  ];

  const badgeClasses = {
    amber: 'bg-amber-500 text-neutral-950',
    emerald: 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30',
    rose: 'bg-rose-500/20 text-rose-300 border border-rose-500/30',
    neutral: 'bg-[#222222] text-neutral-300',
  };

  return (
    <div className="min-h-[100dvh] bg-[#121212] text-white overflow-x-hidden">
      {/* Minimal Sticky Top Header (Brand Identity + Mobile Menu Trigger Only — No Duplicate Action Buttons) */}
      <header className="bg-[#121212]/95 backdrop-blur-md border-b border-neutral-800 text-[#ededed] sticky top-0 z-50 pt-[env(safe-area-inset-top)]">
        <div className="w-full px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {vendor.logo_url ? (
              <img
                src={vendor.logo_url}
                alt={vendor.business_name}
                className="w-9 h-9 rounded-lg object-cover border border-neutral-700 bg-[#181818] shrink-0"
              />
            ) : (
              <div className="w-9 h-9 rounded-lg bg-amber-500 flex items-center justify-center font-semibold text-neutral-950 text-xs tracking-wider shrink-0">
                MKTF
              </div>
            )}
            <div className="min-w-0">
              <span className="font-medium tracking-tight text-[#ededed] block text-sm leading-tight truncate">
                {vendor.business_name}
              </span>
              <span className="text-[11px] text-neutral-400 font-normal block truncate">
                {vendor.partner_type === 'fabric_dealer' ? 'Fabric Dealer Portal' : 'Design Creator Portal'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <NotificationBellButton />
          {/* Mobile Drawer Trigger (Android & iOS/iPadOS) */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Open navigation menu"
            className="sm:hidden p-2.5 min-w-[44px] min-h-[44px] rounded-xl bg-[#1c1c1c] active:bg-[#282828] border border-neutral-800 text-neutral-200 flex items-center justify-center cursor-pointer"
          >
            <Menu className="w-5 h-5" strokeWidth={1.75} />
          </button>
          </div>
        </div>

        {/* Mobile Touch Tab Strip (44px+ tap targets for Android & Apple touchscreens) */}
        <div className="flex sm:hidden items-center gap-1.5 px-3 py-2 border-t border-neutral-800/80 overflow-x-auto bg-[#141414] no-scrollbar">
          {navItems.map(({ id, shortLabel, badge, badgeTone = 'neutral' }) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`px-3.5 py-2 min-h-[40px] rounded-xl text-xs font-semibold whitespace-nowrap flex items-center gap-1.5 cursor-pointer transition ${
                activeTab === id
                  ? 'bg-[#222222] text-[#ededed] border border-neutral-700'
                  : 'text-neutral-400 active:text-white'
              }`}
            >
              <span>{shortLabel}</span>
              {badge !== undefined && (
                <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${badgeClasses[badgeTone]}`}>
                  {badge}
                </span>
              )}
            </button>
          ))}
        </div>
      </header>

      {/* Mobile Slide-Over Sidebar Drawer (Android & Apple Safe-Area Support) */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 sm:hidden flex">
          <div
            onClick={() => setMobileMenuOpen(false)}
            className="fixed inset-0 bg-black/75 backdrop-blur-xs"
          />
          <aside className="relative z-10 w-72 max-w-[82vw] h-[100dvh] bg-[#141414] border-r border-neutral-800 flex flex-col justify-between pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
            <div>
              <div className="h-16 px-4 border-b border-neutral-800 flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-amber-400">
                  Partner Menu
                </span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close menu"
                  className="p-2 min-w-[40px] min-h-[40px] rounded-lg bg-[#222222] text-neutral-300 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-3 space-y-1.5">
                {navItems.map(({ id, label, Icon, badge, badgeTone = 'neutral' }) => {
                  const isActive = activeTab === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        setActiveTab(id);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center justify-between gap-2 px-3 py-3 min-h-[44px] rounded-xl text-xs font-medium transition cursor-pointer ${
                        isActive
                          ? 'bg-[#222222] text-[#ededed] border border-neutral-700'
                          : 'text-neutral-300 hover:bg-[#1c1c1c]'
                      }`}
                    >
                      <span className="flex items-center gap-3">
                        <Icon className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                        <span>{label}</span>
                      </span>
                      {badge !== undefined && (
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${badgeClasses[badgeTone]}`}>
                          {badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="p-3 border-t border-neutral-800 space-y-1.5">
              <Link
                href="/order/new"
                target="_blank"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-3 px-3 py-3 min-h-[44px] rounded-xl text-xs font-medium text-neutral-200 hover:bg-[#1c1c1c]"
              >
                <PlusCircle className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                <span>Place Order</span>
              </Link>

              <Link
                href="/catalogue"
                target="_blank"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-3 px-3 py-3 min-h-[44px] rounded-xl text-xs font-medium text-neutral-200 hover:bg-[#1c1c1c]"
              >
                <ExternalLink className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                <span>Public Catalogue</span>
              </Link>

              <button
                type="button"
                onClick={handleSignOut}
                className="w-full flex items-center gap-3 px-3 py-3 min-h-[44px] rounded-xl text-xs font-semibold text-rose-400 hover:bg-rose-500/10 cursor-pointer"
              >
                <LogOut className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                <span>Sign Out</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Desktop Collapsible Left Sidebar Rail (PC & Mac / iPad Landscape) */}
      <aside
        onMouseEnter={() => setSidebarHovered(true)}
        onMouseLeave={() => setSidebarHovered(false)}
        aria-label="Vendor Portal Navigation Rail"
        className={`fixed top-16 left-0 bottom-0 z-40 hidden sm:flex flex-col justify-between bg-[#121212]/95 backdrop-blur-md border-r border-neutral-800 transition-all duration-200 ease-out overflow-hidden ${
          sidebarHovered ? 'w-64' : 'w-14'
        }`}
      >
        <div className="py-3 px-2 space-y-1">
          {navItems.map(({ id, label, shortcutNum, Icon, badge, badgeTone = 'neutral' }) => {
            const isActive = activeTab === id;
            const hoverTitle = shortcutPrefix ? `${label} (${shortcutPrefix}${shortcutNum})` : label;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                title={hoverTitle}
                aria-label={hoverTitle}
                className={`group/item w-full flex items-center justify-between gap-3 px-2.5 py-2.5 rounded-lg text-xs font-medium transition whitespace-nowrap cursor-pointer ${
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

                {sidebarHovered && badge !== undefined && (
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold shrink-0 ${badgeClasses[badgeTone]}`}>
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="py-3 px-2 border-t border-neutral-800 space-y-1">
          <Link
            href="/order/new"
            target="_blank"
            title="Place Customer Order"
            className="flex items-center gap-3 px-2.5 py-2.5 rounded-lg text-xs font-medium text-neutral-300 hover:text-[#ededed] hover:bg-[#1c1c1c] transition whitespace-nowrap"
          >
            <PlusCircle className="w-4 h-4 shrink-0" strokeWidth={1.75} />
            <span
              className={`transition-opacity duration-150 ${
                sidebarHovered ? 'opacity-100' : 'opacity-0 pointer-events-none'
              }`}
            >
              Place Order
            </span>
          </Link>

          <Link
            href="/catalogue"
            target="_blank"
            title="Public Catalogue"
            className="flex items-center gap-3 px-2.5 py-2.5 rounded-lg text-xs font-medium text-neutral-300 hover:text-[#ededed] hover:bg-[#1c1c1c] transition whitespace-nowrap"
          >
            <ExternalLink className="w-4 h-4 shrink-0" strokeWidth={1.75} />
            <span
              className={`transition-opacity duration-150 ${
                sidebarHovered ? 'opacity-100' : 'opacity-0 pointer-events-none'
              }`}
            >
              Public Catalogue
            </span>
          </Link>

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

      {/* Main Content Area */}
      <main className="sm:pl-14 pb-[env(safe-area-inset-bottom)] transition-all duration-200">
        {activeTab === 'catalog' && (
          <VendorDashboardClient vendor={vendor} items={items} />
        )}

        {(activeTab === 'dispatch' || activeTab === 'payout') && (
          <div className="max-w-6xl mx-auto px-4 md:px-8 pt-6 pb-12">
            <PayoutDispatchPanel
              vendor={vendor}
              dispatchOrders={dispatchOrders}
              forcedTab={activeTab}
            />
          </div>
        )}
      </main>
    </div>
  );
}
