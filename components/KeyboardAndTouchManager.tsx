'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';

type ShortcutCategory = 'All' | 'Customer' | 'Vendor' | 'Branch Staff' | 'Master Admin' | 'Mobile (Android & iOS)';

interface ShortcutEntry {
  id: string;
  category: Exclude<ShortcutCategory, 'All'>;
  action: string;
  description: string;
  keys: string[];
  platform: 'PC' | 'Mobile' | 'Both';
}

const KEYMAP_ENTRIES: ShortcutEntry[] = [
  // Customer Shortcuts
  {
    id: 'cust-enter-name',
    category: 'Customer',
    action: 'Jump Name → Phone → Measurements',
    description: 'Press Enter inside Full Name to focus Phone Number, or inside Phone Number to continue.',
    keys: ['Enter'],
    platform: 'Both',
  },
  {
    id: 'cust-track-search',
    category: 'Customer',
    action: 'Focus Search / Order Tracking Bar',
    description: 'Focus the fabric search, catalogue search, or tracking lookup input immediately.',
    keys: ['/'],
    platform: 'PC',
  },
  {
    id: 'cust-submit-chat',
    category: 'Customer',
    action: 'Send Negotiation or Support Message',
    description: 'Submit multi-line price counter-offers or Atelier messages from the keyboard.',
    keys: ['Ctrl / ⌘', 'Enter'],
    platform: 'PC',
  },

  // Vendor Shortcuts
  {
    id: 'vendor-bulk-select',
    category: 'Vendor',
    action: 'Multi-Select Catalogue Items',
    description: 'Ctrl/⌘+Click cards on PC or long-press on Android/iPhone to bulk mark sold out or delete.',
    keys: ['Ctrl / ⌘', 'Click'],
    platform: 'Both',
  },

  // Branch Staff Shortcuts
  {
    id: 'staff-floor-nav',
    category: 'Branch Staff',
    action: 'Switch Floor Queue / School Projects',
    description: 'Jump directly between Active Floor Queue (Alt+1) and School Projects (Alt+2).',
    keys: ['Alt / ⌥', '1 .. 2'],
    platform: 'PC',
  },
  {
    id: 'staff-quick-search',
    category: 'Branch Staff',
    action: 'Quick Search Assigned Orders',
    description: 'Jump straight to the order reference or customer filter input on the workshop floor.',
    keys: ['Ctrl / ⌘', 'K'],
    platform: 'PC',
  },

  // Master Admin Shortcuts
  {
    id: 'admin-rail-nav',
    category: 'Master Admin',
    action: 'Switch Admin Workspace Modules',
    description: 'Alt+1 Dashboard, Alt+2 Orders, Alt+3 Support, Alt+4 School Projects, Alt+5 Child Shops, Alt+6 Catalog, Alt+7 Artisan Floor.',
    keys: ['Alt / ⌥', '1 .. 7'],
    platform: 'PC',
  },
  {
    id: 'admin-save-form',
    category: 'Master Admin',
    action: 'Save Active Form / Pricing / Upload',
    description: 'Triggers the primary Save / Publish action on the active form instead of browser Save Page.',
    keys: ['Ctrl / ⌘', 'S'],
    platform: 'PC',
  },
  {
    id: 'admin-keymap',
    category: 'Master Admin',
    action: 'Open Keymap Reference',
    description: 'Opens or closes this searchable shortcut reference from any screen on PC/Mac.',
    keys: ['?'],
    platform: 'PC',
  },
  {
    id: 'global-esc',
    category: 'Master Admin',
    action: 'Close Active Modal / Lightbox / Preview',
    description: 'Dismisses open full-screen previews, modals, or this keymap window.',
    keys: ['Esc'],
    platform: 'PC',
  },

  // Android & iPhone Touch / Virtual Keyboard Ergonomics
  {
    id: 'mobile-tel-pad',
    category: 'Mobile (Android & iOS)',
    action: 'Auto Numeric Dialpad on Phone Fields',
    description: 'Automatically opens the 0–9 phone keypad on Android & iPhone with a Next key.',
    keys: ['Phone Dialpad'],
    platform: 'Mobile',
  },
  {
    id: 'mobile-decimal-pad',
    category: 'Mobile (Android & iOS)',
    action: 'Auto Decimal Keypad on Prices & Quotes',
    description: 'Opens numeric keypad for Naira amounts, counter-offers, and garment counts.',
    keys: ['123 Keypad'],
    platform: 'Mobile',
  },
  {
    id: 'mobile-search-key',
    category: 'Mobile (Android & iOS)',
    action: 'Native Search / Go Return Key',
    description: 'Converts the Android/iOS keyboard Return button into a Search/Go action on lookup bars.',
    keys: ['Keyboard Search'],
    platform: 'Mobile',
  },
];

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName.toLowerCase();
  return tag === 'input' || tag === 'textarea' || tag === 'select' || target.isContentEditable;
}

function isDesktopPc(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const isTouchMobileUa = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile/i.test(
    navigator.userAgent || ''
  );
  if (isTouchMobileUa) return false;
  const hasFinePointer =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  return hasFinePointer && window.innerWidth >= 768;
}

export default function KeyboardAndTouchManager() {
  const pathname = usePathname() || '';
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeTab, setActiveTab] = useState<ShortcutCategory>('All');

  // 1. Enhance Android & iPhone virtual keyboards AND attach hover-only PC/Mac shortcut tooltips
  useEffect(() => {
    const isDesktopHover =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(hover: hover) and (pointer: fine)').matches;

    const isMac =
      typeof navigator !== 'undefined' &&
      /Mac|iPod|iPhone|iPad/i.test(navigator.platform || navigator.userAgent || '');

    const modKey = isMac ? '⌘' : 'Ctrl+';
    const altKey = isMac ? '⌥' : 'Alt+';

    const adminRouteShortcuts: Record<string, string> = {
      '/admin': `${altKey}1`,
      '/admin/orders': `${altKey}2`,
      '/admin/support': `${altKey}3`,
      '/admin/school-projects': `${altKey}4`,
      '/admin/shops': `${altKey}5`,
      '/admin/catalog': `${altKey}6`,
      '/shop/dashboard': `${altKey}7`,
      '/staff/branch-floor': `${altKey}7`,
    };

    const staffRouteShortcuts: Record<string, string> = {
      '/staff/branch-floor': `${altKey}1`,
      '/staff/school-projects': `${altKey}2`,
    };

    const enhanceDom = () => {
      // Mobile virtual keyboard ergonomics (Android & iOS)
      const inputs = document.querySelectorAll<HTMLInputElement>('input');
      inputs.forEach((inp) => {
        const type = (inp.getAttribute('type') || 'text').toLowerCase();
        const placeholder = (inp.getAttribute('placeholder') || '').toLowerCase();
        const aria = (inp.getAttribute('aria-label') || '').toLowerCase();
        const combined = `${type} ${placeholder} ${aria}`;

        if (type === 'tel' || combined.includes('phone') || combined.includes('whatsapp') || combined.includes('080')) {
          if (!inp.hasAttribute('inputmode')) inp.setAttribute('inputmode', 'tel');
          if (!inp.hasAttribute('enterkeyhint')) inp.setAttribute('enterkeyhint', 'next');
        } else if (type === 'number' || combined.includes('price') || combined.includes('amount') || combined.includes('₦')) {
          if (!inp.hasAttribute('inputmode')) inp.setAttribute('inputmode', 'decimal');
          if (!inp.hasAttribute('enterkeyhint')) inp.setAttribute('enterkeyhint', 'next');
        } else if (
          type === 'search' ||
          combined.includes('search') ||
          combined.includes('ord-') ||
          combined.includes('reference') ||
          combined.includes('track')
        ) {
          if (!inp.hasAttribute('enterkeyhint')) inp.setAttribute('enterkeyhint', 'search');
          if (isDesktopHover && !inp.getAttribute('title')) {
            inp.setAttribute('title', `Search (/ or ${modKey}K)`);
          }
        } else if (type === 'text' || type === 'email') {
          if (!inp.hasAttribute('enterkeyhint')) inp.setAttribute('enterkeyhint', 'next');
        }
      });

      // Hover-only tooltips on PC/Mac (never shown on phones or inline next to labels)
      if (!isDesktopHover) return;

      document
        .querySelectorAll<HTMLElement>('[data-modal-close], [aria-label="Close"], [aria-label="Close modal"], [aria-label="Close preview"]')
        .forEach((el) => {
          if (!el.getAttribute('title')) {
            el.setAttribute('title', 'Close (Esc)');
          }
        });

      document.querySelectorAll<HTMLButtonElement>('main form button[type="submit"]').forEach((btn) => {
        if (!btn.getAttribute('title')) {
          btn.setAttribute('title', `Save / Submit (${modKey}S)`);
        }
      });

      const routeMap = pathname.startsWith('/admin')
        ? adminRouteShortcuts
        : pathname.startsWith('/staff') || pathname.startsWith('/shop')
        ? staffRouteShortcuts
        : null;

      if (routeMap) {
        document.querySelectorAll<HTMLAnchorElement>('a[href]').forEach((a) => {
          const href = a.getAttribute('href') || '';
          const shortcut = routeMap[href];
          if (shortcut && !a.getAttribute('title')) {
            const label = (a.textContent || '').trim();
            a.setAttribute('title', label ? `${label} (${shortcut})` : shortcut);
          }
        });
      }
    };

    let observer: MutationObserver | null = null;
    let debounceTimer: number | null = null;

    const scheduleEnhance = (delay = 150) => {
      if (debounceTimer !== null) {
        window.clearTimeout(debounceTimer);
      }
      debounceTimer = window.setTimeout(() => {
        debounceTimer = null;
        enhanceDom();
      }, delay);
    };

    // Delay initial DOM attribute enhancements so React SSR/Suspense hydration completes first
    scheduleEnhance(300);
    observer = new MutationObserver(() => scheduleEnhance(150));
    observer.observe(document.body, { childList: true, subtree: true });

    return () => {
      if (debounceTimer !== null) {
        window.clearTimeout(debounceTimer);
      }
      observer?.disconnect();
    };
  }, [pathname]);

  // 2. Listen for custom open event from Admin Sidebar Rail (PC/Mac only)
  useEffect(() => {
    const openHandler = () => {
      if (isDesktopPc()) setIsOpen(true);
    };
    const resizeHandler = () => {
      if (!isDesktopPc()) setIsOpen(false);
    };
    window.addEventListener('mktf:open-keymap', openHandler);
    window.addEventListener('resize', resizeHandler);
    return () => {
      window.removeEventListener('mktf:open-keymap', openHandler);
      window.removeEventListener('resize', resizeHandler);
    };
  }, []);

  // 3. Global PC & Mac keyboard shortcuts (strictly disabled on phones/tablets)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isDesktopPc()) return;
      const typing = isTypingTarget(e.target);

      // Esc closes Keymap dialog or any open modal/lightbox
      if (e.key === 'Escape') {
        if (isOpen) {
          e.preventDefault();
          setIsOpen(false);
          return;
        }
        const closeBtn = document.querySelector<HTMLElement>(
          '[data-modal-close], [aria-label="Close"], [aria-label="Close modal"], [aria-label="Close preview"]'
        );
        if (closeBtn) {
          closeBtn.click();
        }
        return;
      }

      // '?' or Ctrl+/ / Cmd+/ opens Keymap Cheatsheet
      if ((e.key === '?' && !typing) || ((e.ctrlKey || e.metaKey) && e.key === '/')) {
        e.preventDefault();
        setIsOpen((prev) => !prev);
        return;
      }

      // '/' or Ctrl+K / Cmd+K focuses primary search/lookup bar
      if ((!typing && e.key === '/') || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k')) {
        const searchInput = document.querySelector<HTMLInputElement>(
          'input[type="search"], input[placeholder*="ORD-" i], input[placeholder*="Search" i], input[placeholder*="reference" i], input[placeholder*="Sani Musa" i]'
        );
        if (searchInput) {
          e.preventDefault();
          searchInput.focus();
          searchInput.select?.();
        }
        return;
      }

      // Ctrl+S / Cmd+S triggers active form submit/save
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        const activeForm =
          (e.target instanceof HTMLElement ? e.target.closest('form') : null) ||
          document.querySelector<HTMLFormElement>('main form');
        const saveBtn =
          activeForm?.querySelector<HTMLButtonElement>('button[type="submit"]') ||
          Array.from(document.querySelectorAll<HTMLButtonElement>('main button')).find((b) =>
            /save|submit|update|confirm|publish|send quote/i.test(b.textContent || '')
          );
        if (saveBtn && !saveBtn.disabled) {
          e.preventDefault();
          saveBtn.click();
        }
        return;
      }

      // Alt + 1..7 Workspace Navigation for Admin & Branch Staff
      if (e.altKey && !e.ctrlKey && !e.metaKey && /^[1-7]$/.test(e.key)) {
        const idx = Number(e.key) - 1;
        if (pathname.startsWith('/admin')) {
          const adminRoutes = [
            '/admin',
            '/admin/orders',
            '/admin/support',
            '/admin/school-projects',
            '/admin/shops',
            '/admin/catalog',
            '/staff/branch-floor',
          ];
          if (adminRoutes[idx]) {
            e.preventDefault();
            router.push(adminRoutes[idx]);
          }
        } else if (pathname.startsWith('/staff') || pathname.startsWith('/shop')) {
          const staffRoutes = ['/staff/branch-floor', '/staff/school-projects'];
          if (staffRoutes[idx]) {
            e.preventDefault();
            router.push(staffRoutes[idx]);
          }
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, pathname, router]);

  const filteredShortcuts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return KEYMAP_ENTRIES.filter((item) => {
      if (item.category === 'Mobile (Android & iOS)') return false;
      if (item.platform === 'Mobile') return false;
      const matchesTab = activeTab === 'All' || item.category === activeTab;
      if (!matchesTab) return false;
      if (!q) return true;
      return (
        item.action.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.keys.some((k) => k.toLowerCase().includes(q))
      );
    });
  }, [query, activeTab]);

  if (!isOpen || !isDesktopPc()) return null;

  const tabs: ShortcutCategory[] = [
    'All',
    'Customer',
    'Vendor',
    'Branch Staff',
    'Master Admin',
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="mktf-keymap-title"
      onClick={() => setIsOpen(false)}
      className="fixed inset-0 z-[100] bg-black/75 backdrop-blur-sm hidden md:flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl bg-[#181818] border border-neutral-800 text-[#ededed] rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
      >
        {/* Minimalist Dialog Header */}
        <div className="px-5 py-4 bg-[#121212] border-b border-neutral-800 flex items-center justify-between gap-4">
          <div>
            <h2 id="mktf-keymap-title" className="text-base font-medium text-[#ededed] leading-tight">
              Keyboard Shortcuts
            </h2>
            <p className="text-xs text-neutral-400 mt-0.5">
              Hover any button or icon on PC/Mac to view its shortcut.
            </p>
          </div>

          <button
            type="button"
            data-modal-close
            aria-label="Close"
            title="Close (Esc)"
            onClick={() => setIsOpen(false)}
            className="w-8 h-8 rounded-lg bg-[#222222] hover:bg-[#2c2c2c] text-neutral-300 hover:text-white text-sm flex items-center justify-center border border-neutral-800 transition cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Search & Role Filter Strip */}
        <div className="px-5 py-3 bg-[#181818] border-b border-neutral-800 space-y-3">
          <input
            type="search"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter actions or keys..."
            className="w-full px-3.5 py-2 rounded-xl !bg-[#121212] border border-neutral-800 text-sm !text-[#ededed] placeholder:text-neutral-500 focus:outline-none focus:border-neutral-600"
          />

          <div className="flex flex-wrap gap-1.5">
            {tabs.map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveTab(tab)}
                className={`px-3 py-1 rounded-lg text-xs font-medium transition cursor-pointer ${
                  activeTab === tab
                    ? 'bg-[#ededed] text-[#121212]'
                    : 'bg-[#222222] text-neutral-300 hover:bg-[#2c2c2c] hover:text-white'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        {/* Shortcut List */}
        <div className="overflow-y-auto divide-y divide-neutral-800/80 px-5 py-2">
          {filteredShortcuts.length === 0 ? (
            <div className="py-10 text-center text-sm text-neutral-400">
              No shortcuts match &ldquo;{query}&rdquo;.
            </div>
          ) : (
            filteredShortcuts.map((item) => (
              <div
                key={item.id}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
              >
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-medium text-[#ededed]">{item.action}</span>
                    <span className="text-[11px] text-neutral-400 px-2 py-0.5 rounded-full bg-[#222222] border border-neutral-800">
                      {item.category}
                    </span>
                  </div>
                  <p className="text-xs text-neutral-400 leading-relaxed">{item.description}</p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {item.keys.map((k, i) => (
                    <React.Fragment key={k}>
                      {i > 0 && <span className="text-neutral-500 text-xs">+</span>}
                      <kbd className="px-2 py-0.5 rounded-md bg-[#121212] border border-neutral-700 text-neutral-200 font-mono text-xs">
                        {k}
                      </kbd>
                    </React.Fragment>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}