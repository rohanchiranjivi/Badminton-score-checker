'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, CheckCircle2, RotateCcw, Trophy } from 'lucide-react';
import type { MatchRecord } from '@/lib/db';
import { isMatchReadyToFinish } from '@/lib/scoring';
import { LoginCard } from '@/components/LoginCard';

export function UmpireScorerClient({
  initialCanScore,
  initialMatch,
}: {
  initialCanScore: boolean;
  initialMatch: MatchRecord;
}) {
  const router = useRouter();
  const [canScore, setCanScore] = useState(initialCanScore);
  const [match, setMatch] = useState<MatchRecord>(initialMatch);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (canScore) return;
    let active = true;
    const t = setTimeout(() => {
      fetch('/api/auth', { cache: 'no-store' })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (active && (data?.isAdmin || data?.umpire)) {
            setCanScore(true);
          }
        })
        .catch(() => undefined);
    }, 0);
    return () => {
      active = false;
      clearTimeout(t);
    };
  }, [canScore]);

  if (!canScore) {
    return (
      <LoginCard
        role="umpire"
        title="Umpire Login"
        subtitle="Enter your umpire name and unique code assigned by Admin"
        onSuccess={() => {
          setCanScore(true);
          router.refresh();
        }}
      />
    );
  }

  async function sendAction(
    action: 'POINT_A' | 'POINT_B' | 'UNDO' | 'FINISH'
  ) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/matches/${match.id}/score`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not update score.');
        return;
      }
      if (data.match) {
        setMatch(data.match);
      }
    } catch {
      setError('Network error saving score.');
    } finally {
      setBusy(false);
    }
  }

  const readyToFinish = isMatchReadyToFinish({
    status: match.status,
    scoreA: match.scoreA,
    scoreB: match.scoreB,
    gamesWonA: match.gamesWonA,
    gamesWonB: match.gamesWonB,
    games: match.games,
    winnerSide: match.winnerSide,
  });

  const isFinished = match.status === 'FINISHED';

  return (
    <main className="mx-auto max-w-2xl px-3 py-4 sm:py-6 space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between rounded-2xl border border-slate-800 bg-[#0F172A] px-4 py-3">
        <div className="flex items-center gap-3">
          <Link
            href="/umpire"
            className="rounded-lg border border-slate-700 bg-slate-800 p-2 text-slate-200 hover:text-white"
            aria-label="Back to match list"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <div className="text-xs font-extrabold uppercase tracking-wider text-cyan-400">
              {match.court}
              {match.umpireName ? ` · Umpire: ${match.umpireName}` : ''}
            </div>
            <div className="text-xs text-slate-400">
              BWF Rules · To 21 (Win by 2, Max 30) · Best of 3
            </div>
          </div>
        </div>

        <span
          className={`rounded-full px-3 py-1 text-xs font-extrabold uppercase ${
            isFinished
              ? 'bg-slate-800 text-slate-300'
              : match.status === 'LIVE'
                ? 'bg-lime-400/15 text-lime-300 border border-lime-400/30'
                : 'bg-sky-500/15 text-sky-300'
          }`}
        >
          {match.status}
        </span>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-4 py-2.5 text-xs font-semibold text-rose-200">
          {error}
        </div>
      )}

      {/* Completed Games & Games Won Summary */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#0F172A] px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {match.games.length > 0 ? (
            match.games.map((g) => (
              <span
                key={g.gameNumber}
                className="rounded-md border border-slate-700 bg-[#070B14] px-2.5 py-1 font-mono text-xs font-bold text-slate-200 tabular-nums"
              >
                G{g.gameNumber}: {g.scoreA}–{g.scoreB}
              </span>
            ))
          ) : (
            <span className="text-xs text-slate-400">Game 1 in progress</span>
          )}
        </div>

        <div className="font-mono text-sm font-black tabular-nums">
          <span className="text-xs font-sans text-slate-400 mr-2">GAMES WON</span>
          <span className="text-cyan-300">{match.gamesWonA}</span>
          <span className="mx-1.5 text-slate-600">–</span>
          <span className="text-rose-300">{match.gamesWonB}</span>
        </div>
      </div>

      {/* Match Winner Ready / Finished Notice */}
      {(readyToFinish || isFinished) && (
        <div className="rounded-xl border border-lime-400/40 bg-lime-400/10 p-3.5 text-sm font-bold text-lime-300 flex items-center gap-2">
          <Trophy className="h-5 w-5 shrink-0" />
          {isFinished
            ? `Match Finished! Winner: ${match.winnerName ?? 'Saved'} (${match.gamesWonA}–${match.gamesWonB})`
            : `${match.winnerSide === 'A' ? match.playerAName : match.playerBName} reached 2 games won — tap "Finish match" to save!`}
        </div>
      )}

      {/* Two Big Tap Buttons */}
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          disabled={busy || isFinished || readyToFinish}
          onClick={() => void sendAction('POINT_A')}
          className="flex min-h-[220px] sm:min-h-[260px] flex-col justify-between rounded-2xl border-2 border-cyan-400/70 bg-[#0F172A] p-4 sm:p-5 text-left active:scale-[0.98] transition-transform disabled:opacity-50"
        >
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-cyan-400">
              Player A · Games: {match.gamesWonA}
            </div>
            <div className="mt-1 text-base sm:text-xl font-extrabold text-white leading-snug">
              {match.playerAName}
            </div>
          </div>

          <div className="my-2 text-center font-mono text-7xl sm:text-8xl font-black tabular-nums text-cyan-300">
            {match.scoreA}
          </div>

          <div className="rounded-xl bg-cyan-400/15 py-2 text-center text-xs font-extrabold uppercase tracking-wider text-cyan-300 border border-cyan-400/30">
            +1 Point
          </div>
        </button>

        <button
          type="button"
          disabled={busy || isFinished || readyToFinish}
          onClick={() => void sendAction('POINT_B')}
          className="flex min-h-[220px] sm:min-h-[260px] flex-col justify-between rounded-2xl border-2 border-rose-400/70 bg-[#0F172A] p-4 sm:p-5 text-left active:scale-[0.98] transition-transform disabled:opacity-50"
        >
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-rose-400">
              Player B · Games: {match.gamesWonB}
            </div>
            <div className="mt-1 text-base sm:text-xl font-extrabold text-white leading-snug">
              {match.playerBName}
            </div>
          </div>

          <div className="my-2 text-center font-mono text-7xl sm:text-8xl font-black tabular-nums text-rose-300">
            {match.scoreB}
          </div>

          <div className="rounded-xl bg-rose-400/15 py-2 text-center text-xs font-extrabold uppercase tracking-wider text-rose-300 border border-rose-400/30">
            +1 Point
          </div>
        </button>
      </div>

      {/* Undo & Finish Match Controls */}
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          disabled={busy || match.history.length === 0 || isFinished}
          onClick={() => void sendAction('UNDO')}
          className="flex items-center justify-center gap-2 rounded-2xl border border-slate-700 bg-[#0F172A] py-4 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-40"
        >
          <RotateCcw className="h-4 w-4 text-amber-300" />
          Undo Last Point ({match.history.length})
        </button>

        <button
          type="button"
          disabled={busy || isFinished}
          onClick={() => {
            if (
              readyToFinish ||
              window.confirm('Finish this match and save the current result?')
            ) {
              void sendAction('FINISH');
            }
          }}
          className={`flex items-center justify-center gap-2 rounded-2xl py-4 text-sm font-extrabold transition-colors disabled:opacity-40 ${
            readyToFinish
              ? 'bg-lime-400 text-slate-950 hover:bg-lime-300'
              : 'border border-lime-400/40 bg-lime-400/15 text-lime-300 hover:bg-lime-400/25'
          }`}
        >
          <CheckCircle2 className="h-4 w-4" />
          {isFinished ? 'Result Saved' : 'Finish match'}
        </button>
      </div>
    </main>
  );
}
