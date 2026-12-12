'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { LogOut, Smartphone, UserCheck } from 'lucide-react';
import type { UmpireSession } from '@/lib/auth';
import type { PublicMatchItem } from '@/components/PublicScoresClient';
import { LoginCard } from '@/components/LoginCard';

function MatchCardLink({
  m,
  assignedToMe,
}: {
  m: PublicMatchItem;
  assignedToMe: boolean;
}) {
  return (
    <Link
      href={`/umpire/${m.id}`}
      className={`rounded-2xl border p-4 space-y-2 transition-colors ${
        assignedToMe
          ? 'border-cyan-400/70 bg-[#0F172A] hover:border-cyan-300 shadow-lg shadow-cyan-500/5'
          : m.status === 'LIVE'
            ? 'border-lime-400/50 bg-[#0F172A] hover:border-lime-400'
            : 'border-slate-800 bg-[#0F172A] hover:border-cyan-400'
      }`}
    >
      <div className="flex items-center justify-between text-xs">
        <div className="flex items-center gap-2">
          <span className="rounded bg-slate-800 px-2 py-0.5 font-bold text-slate-200">
            {m.court}
          </span>
          {assignedToMe ? (
            <span className="rounded bg-cyan-400/15 px-2 py-0.5 font-bold text-cyan-300 border border-cyan-400/30">
              Assigned to you
            </span>
          ) : (
            m.umpireName && <span className="text-slate-400">{m.umpireName}</span>
          )}
        </div>
        <span
          className={`font-bold uppercase ${
            m.status === 'LIVE'
              ? 'text-lime-300'
              : m.status === 'FINISHED'
                ? 'text-slate-400'
                : 'text-sky-300'
          }`}
        >
          {m.status}
        </span>
      </div>

      <div className="flex items-center justify-between gap-2 text-sm font-extrabold text-white">
        <span className="truncate text-cyan-200">{m.playerAName}</span>
        <span className="font-mono text-base tabular-nums shrink-0">
          {m.scoreA} – {m.scoreB}
        </span>
        <span className="truncate text-rose-200 text-right">{m.playerBName}</span>
      </div>

      <div className="flex items-center justify-between text-xs text-slate-400">
        <span>
          Games: {m.gamesWonA}–{m.gamesWonB}
        </span>
        <span className="font-bold text-cyan-400">
          {m.status === 'FINISHED' ? 'View Result →' : 'Open Scorer →'}
        </span>
      </div>
    </Link>
  );
}

export function UmpireHubClient({
  initialSession,
  matches,
  tournamentName,
}: {
  initialSession: UmpireSession | null;
  matches: PublicMatchItem[];
  tournamentName: string;
}) {
  const router = useRouter();
  const [session, setSession] = useState<UmpireSession | null>(initialSession);

  useEffect(() => {
    if (session) return;
    let active = true;
    const t = setTimeout(() => {
      fetch('/api/auth', { cache: 'no-store' })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (active && data?.umpire) {
            setSession(data.umpire as UmpireSession);
          }
        })
        .catch(() => undefined);
    }, 0);
    return () => {
      active = false;
      clearTimeout(t);
    };
  }, [session]);

  if (!session) {
    return (
      <LoginCard
        role="umpire"
        title="Umpire Login"
        subtitle="Enter your umpire name and unique code assigned by Admin"
        onSuccess={(s) => {
          if (s) setSession(s);
          router.refresh();
        }}
      />
    );
  }

  async function handleLogout() {
    await fetch('/api/auth?role=umpire', { method: 'DELETE' });
    setSession(null);
    router.refresh();
  }

  const assignedMatches = matches.filter(
    (m) => m.umpireId === session.umpireId
  );
  const otherMatches = matches.filter(
    (m) => m.umpireId !== session.umpireId
  );

  return (
    <main className="mx-auto max-w-4xl px-4 py-6 space-y-8">
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-cyan-400">
            <Smartphone className="h-4 w-4" />
            Umpire Console · {tournamentName}
          </div>
          <h1 className="text-2xl font-black text-white mt-0.5 flex items-center gap-2">
            <UserCheck className="h-5 w-5 text-lime-400" />
            {session.umpireName}
          </h1>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-bold text-slate-200 hover:bg-slate-800"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign Out
        </button>
      </div>

      {/* Assigned Matches Section */}
      <section className="space-y-3">
        <h2 className="text-base font-extrabold text-cyan-300">
          Your Assigned Matches ({assignedMatches.length})
        </h2>
        {assignedMatches.length === 0 ? (
          <div className="rounded-2xl border border-slate-800 bg-[#0F172A] p-6 text-sm text-slate-400">
            No matches are currently assigned to {session.umpireName}.
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {assignedMatches.map((m) => (
              <MatchCardLink key={m.id} m={m} assignedToMe={true} />
            ))}
          </div>
        )}
      </section>

      {/* Other Tournament Matches */}
      {otherMatches.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-base font-extrabold text-slate-300">
            Other Tournament Matches ({otherMatches.length})
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {otherMatches.map((m) => (
              <MatchCardLink key={m.id} m={m} assignedToMe={false} />
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
