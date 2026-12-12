'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Radio, ShieldCheck, Smartphone } from 'lucide-react';

const LINKS = [
  { href: '/', label: 'Public Scores', icon: Radio },
  { href: '/umpire', label: 'Umpire', icon: Smartphone },
  { href: '/admin', label: 'Admin', icon: ShieldCheck },
];

export function Navbar() {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-30 border-b border-slate-800 bg-[#070B14]/90 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4">
        <Link href="/" className="flex items-center gap-2 font-black text-white">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-cyan-400 text-sm font-black text-slate-950">
            SB
          </span>
          <span>SmashBoard</span>
        </Link>

        <nav className="flex items-center gap-1" aria-label="Main navigation">
          {LINKS.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === '/'
                ? pathname === '/'
                : pathname?.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                prefetch={false}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs sm:text-sm font-bold transition-colors ${
                  active
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-300 hover:bg-slate-800/60 hover:text-white'
                }`}
              >
                <Icon
                  className={`h-4 w-4 ${
                    item.href === '/' && active ? 'text-lime-400' : ''
                  }`}
                />
                {item.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
