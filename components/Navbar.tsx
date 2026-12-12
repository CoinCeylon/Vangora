'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LayoutGrid, QrCode, ShieldPlus, Ticket } from 'lucide-react';
import { DualWalletConnect } from '@/components/DualWalletConnect';
import { PWAInstallButton } from '@/components/PWAInstallButton';

const NAV_LINKS = [
  { href: '/', label: 'Marketplace', icon: LayoutGrid },
  { href: '/organizer', label: 'Organizer', icon: ShieldPlus },
  { href: '/my-tickets', label: 'My Tickets', icon: Ticket },
  { href: '/gate', label: 'Gate Scanner', icon: QrCode },
] as const;

export function Navbar() {
  const pathname = usePathname();

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-zinc-800/80 bg-[#09090B]/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <Link
            href="/"
            className="font-display text-lg font-bold tracking-tight text-zinc-50 whitespace-nowrap shrink-0"
          >
            NoctisPass
          </Link>

          {/* Zone 2: 4 Clean Single-Line Navigation Links */}
          <nav
            aria-label="Primary navigation"
            className="hidden lg:flex items-center gap-7"
          >
            {NAV_LINKS.map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`relative py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'text-emerald-400'
                      : 'text-zinc-400 hover:text-zinc-100'
                  }`}
                >
                  {item.label}
                  {active && (
                    <span className="absolute inset-x-0 -bottom-[21px] h-0.5 bg-emerald-400" />
                  )}
                </Link>
              );
            })}
          </nav>

          {/* Zone 3: Primary Wallet Action (+ Install CTA when available) */}
          <div className="flex items-center gap-2.5 shrink-0">
            <PWAInstallButton />
            <DualWalletConnect />
          </div>
        </div>
      </header>

      {/* Mobile Bottom Tab Bar (<= 64px height, within 15% mobile sticky cap) */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 left-0 right-0 z-40 grid h-16 grid-cols-4 border-t border-zinc-800/90 bg-[#09090B]/95 backdrop-blur-md lg:hidden"
      >
        {NAV_LINKS.map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex min-h-[44px] flex-col items-center justify-center gap-1 transition-colors ${
                active ? 'text-emerald-400' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Icon className="h-5 w-5" />
              <span className="text-[11px] font-medium tracking-tight whitespace-nowrap">
                {item.label}
              </span>
            </Link>
          );
        })}
      </nav>
    </>
  );
}
