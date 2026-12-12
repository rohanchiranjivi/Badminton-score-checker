'use client';

import { useEffect, useState } from 'react';
import { Radio, Trophy } from 'lucide-react';
import type { CompletedGame, MatchStatus, Side } from '@/lib/scoring';

export interface PublicMatchItem {
  id: string;
  playerAId: string;
  playerBId: string;
  playerAName: string;
  playerBName: string;
  playerAClub: string;
  playerBClub: string;
  umpireId: string | null;
  umpireName: string | null;
  court: string;
  status: MatchStatus;
  scoreA: number;
  scoreB: number;
  gamesWonA: number;
  gamesWonB: number;
  games: CompletedGame[];
  winnerSide: Side | null;
  winnerName: string | null;
  updatedAt: string;
}

export interface PublicBoardData {
  tournament: { id: string; name: string; venue: string } | null;
  matches: PublicMatchItem[];
}

function MatchCard({ m }: { m: PublicMatchItem }) {
  const isLive = m.status === 'LIVE';
  const isFinished = m.status === 'FINISHED';

  return (
    <article
      className={`rounded-2xl border p-4 sm:p-5 space-y-3 ${
        isLive
          ? 'border-lime-400/50 bg-[#0F172A] shadow-lg shadow-lime-500/5'
          : 'border-slate-800 bg-[#0F172A]'
      }`}
    >
      <div className="flex items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2">
          <span className="rounded-md bg-slate-800 px-2.5 py-1 font-bold text-slate-200">
            {m.court}
          </span>
          {m.umpireName && (
            <span className="text-slate-400">Umpire: {m.umpireName}</span>
          )}
        </div>

        {isLive ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-lime-400/15 px-2.5 py-0.5 font-bold uppercase text-lime-300 border border-lime-400/30">
            <span className="h-1.5 w-1.5 rounded-full bg-lime-400 animate-pulse" />
            Live
          </span>
        ) : isFinished ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-800 px-2.5 py-0.5 font-bold uppercase text-slate-300">
            <Trophy className="h-3 w-3 text-amber-300" />
            Finished
          </span>
        ) : (
          <span className="rounded-full bg-sky-500/10 px-2.5 py-0.5 font-bold uppercase text-sky-300 border border-sky-500/20">
            Upcoming
          </span>
        )}
      </div>

      <div className="space-y-2">
        {/* Player A */}
        <div
          className={`flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 border ${
            m.winnerSide === 'A'
              ? 'border-lime-400/40 bg-lime-400/5'
              : 'border-slate-800 bg-[#070B14]'
          }`}
        >
          <div className="min-w-0">
            <div className="truncate font-bold text-white text-sm sm:text-base">
              {m.playerAName}
            </div>
            {m.playerAClub && (
              <div className="text-xs text-slate-400 truncate">{m.playerAClub}</div>
            )}
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {m.games.map((g) => (
              <span
                key={g.gameNumber}
                className="font-mono text-xs tabular-nums text-slate-400"
              >
                {g.scoreA}
              </span>
            ))}
            <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-xs font-bold text-slate-300 tabular-nums">
              {m.gamesWonA}
            </span>
            {m.status !== 'UPCOMING' && (
              <span className="w-8 text-right font-mono text-2xl font-black tabular-nums text-cyan-300">
                {m.scoreA}
              </span>
            )}
          </div>
        </div>

        {/* Player B */}
        <div
          className={`flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 border ${
            m.winnerSide === 'B'
              ? 'border-lime-400/40 bg-lime-400/5'
              : 'border-slate-800 bg-[#070B14]'
          }`}
        >
          <div className="min-w-0">
            <div className="truncate font-bold text-white text-sm sm:text-base">
              {m.playerBName}
            </div>
            {m.playerBClub && (
              <div className="text-xs text-slate-400 truncate">{m.playerBClub}</div>
            )}
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {m.games.map((g) => (
              <span
                key={g.gameNumber}
                className="font-mono text-xs tabular-nums text-slate-400"
              >
                {g.scoreB}
              </span>
            ))}
            <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-xs font-bold text-slate-300 tabular-nums">
              {m.gamesWonB}
            </span>
            {m.status !== 'UPCOMING' && (
              <span className="w-8 text-right font-mono text-2xl font-black tabular-nums text-rose-300">
                {m.scoreB}
              </span>
            )}
          </div>
        </div>
      </div>

      {isFinished && m.winnerName && (
        <div className="text-xs font-bold text-lime-300">
          Winner: {m.winnerName} ({m.gamesWonA}–{m.gamesWonB})
        </div>
      )}
    </article>
  );
}

export function PublicScoresClient({
  initialData,
}: {
  initialData: PublicBoardData;
}) {
  const [data, setData] = useState<PublicBoardData>(initialData);

  // Poll every 2 seconds for live score updates
  useEffect(() => {
    const timer = setInterval(async () => {
      try {
        const res = await fetch('/api/matches', { cache: 'no-store' });
        if (res.ok) {
          const next = (await res.json()) as PublicBoardData;
          setData(next);
        }
      } catch {
        // Ignore transient network errors during polling
      }
    }, 2000);

    return () => clearInterval(timer);
  }, []);

  const live = data.matches.filter((m) => m.status === 'LIVE');
  const upcoming = data.matches.filter((m) => m.status === 'UPCOMING');
  const finished = data.matches.filter((m) => m.status === 'FINISHED');

  return (
    <main className="mx-auto max-w-5xl px-4 py-6 space-y-8">
      <section className="rounded-2xl border border-slate-800 bg-gradient-to-br from-[#0F172A] via-[#0B1220] to-[#070B14] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xl">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-widest text-cyan-400">
            Official Live Scoreboard
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white mt-0.5">
            {data.tournament?.name ?? 'SmashBoard Tournament'}
          </h1>
          <p className="text-sm text-slate-400 mt-0.5">
            {data.tournament
              ? data.tournament.venue || 'Live matches across Courts 1 – 5'
              : 'Waiting for tournament setup in Admin.'}
          </p>
        </div>
        <div className="inline-flex items-center gap-2 rounded-full border border-lime-400/30 bg-lime-400/10 px-3 py-1.5 text-xs font-bold text-lime-300 self-start">
          <Radio className="h-3.5 w-3.5 animate-pulse" />
          Auto-updating every 2s
        </div>
      </section>

      {/* Live Section */}
      <section className="space-y-3">
        <h2 className="text-lg font-extrabold text-white flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-lime-400" />
          Live Matches ({live.length})
        </h2>
        {live.length > 0 ? (
          <div className="grid gap-4 md:grid-cols-2">
            {live.map((m) => (
              <MatchCard key={m.id} m={m} />
            ))}
          </div>
        ) : (
          <p className="rounded-xl border border-slate-800 bg-[#0F172A] p-4 text-sm text-slate-400">
            No matches currently in progress.
          </p>
        )}
      </section>

      {/* Upcoming Section */}
      <section className="space-y-3">
        <h2 className="text-lg font-extrabold text-white">
          Upcoming Matches ({upcoming.length})
        </h2>
        {upcoming.length > 0 ? (
          <div className="grid gap-4 md:grid-cols-2">
            {upcoming.map((m) => (
              <MatchCard key={m.id} m={m} />
            ))}
          </div>
        ) : (
          <p className="rounded-xl border border-slate-800 bg-[#0F172A] p-4 text-sm text-slate-400">
            No upcoming matches scheduled.
          </p>
        )}
      </section>

      {/* Finished Section */}
      <section className="space-y-3">
        <h2 className="text-lg font-extrabold text-white">
          Finished Matches ({finished.length})
        </h2>
        {finished.length > 0 ? (
          <div className="grid gap-4 md:grid-cols-2">
            {finished.map((m) => (
              <MatchCard key={m.id} m={m} />
            ))}
          </div>
        ) : (
          <p className="rounded-xl border border-slate-800 bg-[#0F172A] p-4 text-sm text-slate-400">
            No finished matches yet.
          </p>
        )}
      </section>
    </main>
  );
}
