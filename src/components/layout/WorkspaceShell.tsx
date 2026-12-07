import React, { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  ChevronRight,
  Coins,
  HandCoins,
  KeyRound,
  Landmark,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  PiggyBank,
  Receipt,
  Sun,
  UserCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { DEPARTMENT_LABELS, useAuth } from '../../context/AuthContext';
import { cn } from '../../lib/format';

export interface NavSection {
  section: string;
  items: {
    href: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[];
}

export const YUSCOOP_NAV: NavSection[] = [
  {
    section: 'Co-operative & Circle',
    items: [
      { href: '/yuscoop', label: 'Dashboard', icon: LayoutDashboard },
      { href: '/yuscoop/circles', label: 'Circle Management', icon: Coins },
      { href: '/yuscoop/members', label: 'Members', icon: Users },
      { href: '/yuscoop/contributions', label: 'Contributions', icon: Wallet },
      { href: '/yuscoop/payouts', label: 'Payouts', icon: HandCoins },
      { href: '/yuscoop/reports', label: 'Reports', icon: BarChart3 },
    ],
  },
  {
    section: 'Yuscoop Finance',
    items: [
      { href: '/yuscoop/savings', label: 'Savings', icon: PiggyBank },
      { href: '/yuscoop/member-details', label: 'Member Details', icon: UserCheck },
      { href: '/yuscoop/loans', label: 'Loans', icon: Landmark },
      { href: '/yuscoop/repayments', label: 'Loan Repayment', icon: Receipt },
      { href: '/yuscoop/transactions', label: 'Transactions', icon: ArrowLeftRight },
    ],
  },
];

export function WorkspaceShell({
  currentRoute,
  onNavigate,
  children,
}: {
  currentRoute: string;
  onNavigate: (route: string) => void;
  children: React.ReactNode;
}) {
  const { profile, activeDepartment, signOut } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [dark, setDark] = useState(() =>
    typeof document !== 'undefined' && document.documentElement.classList.contains('dark')
  );

  useEffect(() => {
    if (dark) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [dark]);

  const currentLabel = (() => {
    for (const sec of YUSCOOP_NAV) {
      const hit = sec.items.find((i) => i.href === currentRoute);
      if (hit) return hit.label;
    }
    return 'Dashboard';
  })();

  const renderSidebarBody = (onItemClick?: () => void) => (
    <div className="flex h-full flex-col bg-[#0E1242] text-white">
      <div className="flex h-16 shrink-0 items-center border-b border-white/10 px-4">
        <button
          type="button"
          onClick={() => {
            onNavigate('/yuscoop');
            onItemClick?.();
          }}
          className="flex h-12 w-44 items-center justify-center overflow-hidden rounded-sm bg-white px-1.5 text-left shadow-xs cursor-pointer"
        >
          <img
            src="/assets/aistudio/WhatsApp_Image_2026-12-03_at_3.53.58_PM_95b4c28f.jpeg"
            alt="YUSFOOK Consulting and Associates LTD"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover object-center"
          />
        </button>
      </div>

      <nav className="flex-1 space-y-5 overflow-y-auto p-3 pt-4">
        {YUSCOOP_NAV.map((group) => (
          <div key={group.section} className="space-y-1">
            <p className="px-3 pb-1 text-[11px] font-semibold tracking-wide text-[#94A3B8]">
              {group.section}
            </p>
            {group.items.map((item) => {
              const Icon = item.icon;
              const isActive = currentRoute === item.href;
              return (
                <button
                  key={item.href}
                  type="button"
                  onClick={() => {
                    onNavigate(item.href);
                    onItemClick?.();
                  }}
                  className={cn(
                    'flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors cursor-pointer',
                    isActive
                      ? 'bg-[#F59E0B] font-semibold text-[#0E1242]'
                      : 'text-[#CBD5E1] hover:bg-white/10 hover:text-white'
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                  {isActive && <ChevronRight className="ml-auto h-4 w-4 shrink-0" />}
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      <div className="space-y-1 border-t border-white/10 p-3">
        <button
          type="button"
          onClick={() => {
            onNavigate('/reset-password');
            onItemClick?.();
          }}
          className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-[#CBD5E1] transition-colors hover:bg-white/10 hover:text-white cursor-pointer"
        >
          <KeyRound className="h-4 w-4 shrink-0" />
          <span>Reset Password</span>
        </button>
        <button
          type="button"
          onClick={() => signOut()}
          className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-[#CBD5E1] transition-colors hover:bg-white/10 hover:text-[#FCA5A5] cursor-pointer"
        >
          <LogOut className="h-4 w-4 shrink-0" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[hsl(var(--background))] text-[hsl(var(--foreground))]">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden w-64 shrink-0 border-r border-[#1A1F5A] bg-[#0E1242] md:flex md:flex-col">
        {renderSidebarBody()}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div
          className="no-print fixed inset-0 z-50 flex md:hidden"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setMobileOpen(false);
          }}
        >
          <div className="fixed inset-0 bg-black/60" onClick={() => setMobileOpen(false)} />
          <div className="relative z-10 flex h-full w-64 flex-col border-r border-[#1A1F5A] bg-[#0E1242]">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="absolute right-3 top-4 z-20 rounded-lg p-1.5 text-[#CBD5E1] hover:bg-white/10 hover:text-white"
              aria-label="Close navigation menu"
            >
              <X className="h-4 w-4" />
            </button>
            {renderSidebarBody(() => setMobileOpen(false))}
          </div>
        </div>
      )}

      {/* Main Content Viewport */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-[hsl(var(--border))] bg-[hsl(var(--card)/0.94)] px-4 backdrop-blur-md md:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-[hsl(var(--muted-foreground))] hover:bg-[hsl(var(--muted))] md:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex min-w-0 items-center gap-2 text-sm">
              <span className="hidden truncate font-medium text-[hsl(var(--muted-foreground))] sm:inline">
                {DEPARTMENT_LABELS[activeDepartment] || 'YUSFOOK'}
              </span>
              <span className="hidden text-[hsl(var(--muted-foreground))] sm:inline">/</span>
              <span className="truncate font-semibold">{currentLabel}</span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setDark((d) => !d)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[hsl(var(--border))] text-[hsl(var(--muted-foreground))] hover:bg-[hsl(var(--muted))] hover:text-[hsl(var(--foreground))] cursor-pointer"
              aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
              title={dark ? 'Light Mode' : 'Dark Mode'}
            >
              {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <div className="flex items-center gap-2.5 rounded-lg px-2 py-1 text-left">
              <div className="hidden text-right sm:block">
                <p className="text-xs font-semibold leading-tight">
                  {profile?.full_name || 'Staff Member'}
                </p>
                <p className="text-[11px] text-[hsl(var(--muted-foreground))]">
                  {profile?.email || ''}
                </p>
              </div>
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#0E1242] text-sm font-semibold text-[#F59E0B] dark:bg-[#F59E0B] dark:text-[#0E1242]">
                {(profile?.full_name || 'Y').charAt(0).toUpperCase()}
              </div>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 md:p-6 lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}
