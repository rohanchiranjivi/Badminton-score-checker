'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Check,
  Copy,
  Edit2,
  KeyRound,
  LogOut,
  Plus,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import type {
  PlayerRecord,
  TournamentRecord,
  UmpireRecord,
} from '@/lib/db';
import { COURTS, type MatchStatus } from '@/lib/scoring';
import type { PublicMatchItem } from '@/components/PublicScoresClient';
import { LoginCard } from '@/components/LoginCard';

export function AdminClient({
  initialIsAdmin,
  initialTournament,
  initialPlayers,
  initialUmpires,
  initialMatches,
}: {
  initialIsAdmin: boolean;
  initialTournament: TournamentRecord | null;
  initialPlayers: PlayerRecord[];
  initialUmpires: UmpireRecord[];
  initialMatches: PublicMatchItem[];
}) {
  const router = useRouter();
  const [isAdmin, setIsAdmin] = useState(initialIsAdmin);
  const [verifyingSession, setVerifyingSession] = useState(false);
  const [tournament, setTournament] = useState(initialTournament);
  const [players, setPlayers] = useState(initialPlayers);
  const [umpires, setUmpires] = useState(initialUmpires);
  const [matches, setMatches] = useState(initialMatches);
  const [msg, setMsg] = useState<string | null>(null);

  // Create tournament form
  const [tName, setTName] = useState('');
  const [tVenue, setTVenue] = useState('');

  // Add player form
  const [pName, setPName] = useState('');
  const [pClub, setPClub] = useState('');

  // Edit player inline state
  const [editPlayerId, setEditPlayerId] = useState<string | null>(null);
  const [editPlayerName, setEditPlayerName] = useState('');
  const [editPlayerClub, setEditPlayerClub] = useState('');

  // Add umpire form
  const [uName, setUName] = useState('');
  const [uCode, setUCode] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [editUmpireId, setEditUmpireId] = useState<string | null>(null);
  const [editUmpireName, setEditUmpireName] = useState('');
  const [editUmpireCode, setEditUmpireCode] = useState('');

  // Create match form
  const [mPlayerA, setMPlayerA] = useState(initialPlayers[0]?.id ?? '');
  const [mPlayerB, setMPlayerB] = useState(initialPlayers[1]?.id ?? '');
  const [mCourt, setMCourt] = useState<string>(COURTS[0]);
  const [mUmpireId, setMUmpireId] = useState<string>('');

  // Edit match inline state
  const [editMatchId, setEditMatchId] = useState<string | null>(null);
  const [editMatchA, setEditMatchA] = useState('');
  const [editMatchB, setEditMatchB] = useState('');
  const [editMatchCourt, setEditMatchCourt] = useState<string>(COURTS[0]);
  const [editMatchUmpireId, setEditMatchUmpireId] = useState<string>('');
  const [editMatchStatus, setEditMatchStatus] = useState<MatchStatus>('UPCOMING');

  const refreshData = useCallback(async () => {
    const res = await fetch('/api/matches', { cache: 'no-store' });
    if (!res.ok) return;
    const data = await res.json();
    setTournament(data.tournament);
    setPlayers(data.players);
    setUmpires(data.umpires ?? []);
    setMatches(data.matches);
    if (data.players.length >= 2) {
      setMPlayerA((prev) => prev || data.players[0].id);
      setMPlayerB((prev) =>
        prev && prev !== data.players[0].id ? prev : data.players[1].id
      );
    }
  }, []);

  // Re-verify live Admin session cookie whenever returning from another menu
  // so stale Client Router Cache never shows the login screen while logged in.
  useEffect(() => {
    if (isAdmin) return;
    let active = true;
    const hadHint =
      typeof window !== 'undefined' &&
      window.sessionStorage.getItem('sb_admin_active') === '1';

    const t = setTimeout(() => {
      if (hadHint && active) setVerifyingSession(true);
      fetch('/api/auth', { cache: 'no-store' })
        .then((res) => (res.ok ? res.json() : null))
        .then(async (data) => {
          if (!active) return;
          if (data?.isAdmin) {
            setIsAdmin(true);
            await refreshData();
          } else if (typeof window !== 'undefined') {
            window.sessionStorage.removeItem('sb_admin_active');
          }
        })
        .finally(() => {
          if (active) setVerifyingSession(false);
        });
    }, 0);

    return () => {
      active = false;
      clearTimeout(t);
    };
  }, [isAdmin, refreshData]);

  if (!isAdmin) {
    if (verifyingSession) {
      return (
        <main className="mx-auto max-w-md px-4 py-16 text-center text-sm text-slate-400">
          Restoring admin session…
        </main>
      );
    }
    return (
      <LoginCard
        role="admin"
        title="Admin Login"
        subtitle="Sign in to manage tournaments, players, umpires, and court matches"
        onSuccess={() => {
          if (typeof window !== 'undefined') {
            window.sessionStorage.setItem('sb_admin_active', '1');
          }
          setIsAdmin(true);
          router.refresh();
          void refreshData();
        }}
      />
    );
  }

  async function handleLogout() {
    if (typeof window !== 'undefined') {
      window.sessionStorage.removeItem('sb_admin_active');
    }
    await fetch('/api/auth?role=admin', { method: 'DELETE' });
    setIsAdmin(false);
    router.refresh();
  }

  async function handleCreateTournament(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const res = await fetch('/api/tournaments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: tName, venue: tVenue }),
    });
    const d = await res.json();
    if (!res.ok) return setMsg(d.error || 'Error creating tournament.');
    setTName('');
    setTVenue('');
    setMPlayerA('');
    setMPlayerB('');
    setMsg(`Created tournament "${d.tournament.name}"`);
    await refreshData();
  }

  async function handleAddPlayer(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const res = await fetch('/api/players', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        tournamentId: tournament?.id,
        name: pName,
        club: pClub,
      }),
    });
    const d = await res.json();
    if (!res.ok) return setMsg(d.error || 'Error adding player.');
    setPName('');
    setPClub('');
    await refreshData();
  }

  async function savePlayerEdit(id: string) {
    const res = await fetch(`/api/players/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: editPlayerName, club: editPlayerClub }),
    });
    if (res.ok) {
      setEditPlayerId(null);
      await refreshData();
    }
  }

  async function removePlayer(id: string) {
    await fetch(`/api/players/${id}`, { method: 'DELETE' });
    await refreshData();
  }

  async function handleAddUmpire(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const res = await fetch('/api/umpires', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        tournamentId: tournament?.id,
        name: uName,
        accessCode: uCode,
      }),
    });
    const d = await res.json();
    if (!res.ok) return setMsg(d.error || 'Error adding umpire.');
    setUName('');
    setUCode('');
    setMsg(
      `Added umpire "${d.umpire.name}" with special login code ${d.umpire.accessCode}`
    );
    await refreshData();
  }

  async function saveUmpireEdit(id: string) {
    setMsg(null);
    const res = await fetch(`/api/umpires/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: editUmpireName,
        accessCode: editUmpireCode,
      }),
    });
    const d = await res.json();
    if (!res.ok) return setMsg(d.error || 'Error updating umpire.');
    setEditUmpireId(null);
    await refreshData();
  }

  async function removeUmpire(id: string) {
    await fetch(`/api/umpires/${id}`, { method: 'DELETE' });
    await refreshData();
  }

  async function handleCreateMatch(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const res = await fetch('/api/matches', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        tournamentId: tournament?.id,
        playerAId: mPlayerA,
        playerBId: mPlayerB,
        umpireId: mUmpireId || null,
        court: mCourt,
      }),
    });
    const d = await res.json();
    if (!res.ok) return setMsg(d.error || 'Error creating match.');
    await refreshData();
  }

  async function saveMatchEdit(id: string) {
    setMsg(null);
    const res = await fetch(`/api/matches/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        playerAId: editMatchA,
        playerBId: editMatchB,
        umpireId: editMatchUmpireId || null,
        court: editMatchCourt,
        status: editMatchStatus,
      }),
    });
    const d = await res.json();
    if (!res.ok) return setMsg(d.error || 'Error updating match.');
    setEditMatchId(null);
    await refreshData();
  }

  async function removeMatch(id: string) {
    await fetch(`/api/matches/${id}`, { method: 'DELETE' });
    await refreshData();
  }

  return (
    <main className="mx-auto max-w-5xl px-4 py-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-cyan-400">
            <ShieldCheck className="h-4 w-4" />
            Admin Dashboard
          </div>
          <h1 className="text-2xl font-black text-white mt-0.5">
            {tournament ? tournament.name : 'Create a Tournament'}
          </h1>
          {tournament?.venue && (
            <p className="text-xs text-slate-400">{tournament.venue}</p>
          )}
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

      {msg && (
        <div className="rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-4 py-2.5 text-xs font-semibold text-cyan-200">
          {msg}
        </div>
      )}

      {/* 1. Create Tournament */}
      <section className="rounded-2xl border border-slate-800 bg-[#0F172A] p-5 space-y-3">
        <h2 className="text-base font-extrabold text-white">
          Create New Tournament
        </h2>
        <form
          onSubmit={handleCreateTournament}
          className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]"
        >
          <input
            type="text"
            required
            placeholder="Tournament Name"
            value={tName}
            onChange={(e) => setTName(e.target.value)}
            className="rounded-xl border border-slate-700 bg-[#070B14] px-3 py-2 text-sm text-white placeholder:text-slate-500"
          />
          <input
            type="text"
            placeholder="Venue (optional)"
            value={tVenue}
            onChange={(e) => setTVenue(e.target.value)}
            className="rounded-xl border border-slate-700 bg-[#070B14] px-3 py-2 text-sm text-white"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-lime-400 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-lime-300"
          >
            <Plus className="h-4 w-4" />
            Create
          </button>
        </form>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* 2. Players Management */}
        <section className="rounded-2xl border border-slate-800 bg-[#0F172A] p-5 space-y-4">
          <h2 className="text-base font-extrabold text-white flex items-center gap-2">
            <Users className="h-4 w-4 text-cyan-400" />
            Players ({players.length})
          </h2>

          <form
            onSubmit={handleAddPlayer}
            className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]"
          >
            <input
              type="text"
              required
              placeholder="Player name"
              value={pName}
              onChange={(e) => setPName(e.target.value)}
              className="rounded-xl border border-slate-700 bg-[#070B14] px-3 py-2 text-sm text-white"
            />
            <input
              type="text"
              placeholder="Club (optional)"
              value={pClub}
              onChange={(e) => setPClub(e.target.value)}
              className="rounded-xl border border-slate-700 bg-[#070B14] px-3 py-2 text-sm text-white"
            />
            <button
              type="submit"
              disabled={!tournament}
              className="inline-flex items-center justify-center gap-1 rounded-xl bg-cyan-400 px-3.5 py-2 text-xs font-extrabold text-slate-950 hover:bg-cyan-300 disabled:opacity-40"
            >
              <Plus className="h-4 w-4" />
              Add
            </button>
          </form>

          {!tournament && (
            <p className="text-xs text-amber-300">
              Create a tournament above first to add players.
            </p>
          )}

          <div className="space-y-2 max-h-64 overflow-y-auto">
            {players.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#070B14] px-3 py-2 text-xs"
              >
                {editPlayerId === p.id ? (
                  <div className="flex flex-1 items-center gap-2">
                    <input
                      type="text"
                      value={editPlayerName}
                      onChange={(e) => setEditPlayerName(e.target.value)}
                      className="flex-1 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-white"
                    />
                    <input
                      type="text"
                      value={editPlayerClub}
                      onChange={(e) => setEditPlayerClub(e.target.value)}
                      className="w-28 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-white"
                    />
                    <button
                      type="button"
                      onClick={() => void savePlayerEdit(p.id)}
                      className="rounded bg-lime-400 p-1 text-slate-950"
                      aria-label="Save player"
                    >
                      <Check className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditPlayerId(null)}
                      className="rounded bg-slate-800 p-1 text-slate-300"
                      aria-label="Cancel"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : (
                  <>
                    <div>
                      <span className="font-bold text-white">{p.name}</span>
                      {p.club && (
                        <span className="ml-2 text-slate-400">({p.club})</span>
                      )}
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setEditPlayerId(p.id);
                          setEditPlayerName(p.name);
                          setEditPlayerClub(p.club);
                        }}
                        className="rounded p-1.5 text-slate-400 hover:text-cyan-300"
                        aria-label={`Edit ${p.name}`}
                      >
                        <Edit2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void removePlayer(p.id)}
                        className="rounded p-1.5 text-slate-400 hover:text-rose-400"
                        aria-label={`Delete ${p.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* 3. Umpires Management */}
        <section className="rounded-2xl border border-slate-800 bg-[#0F172A] p-5 space-y-4">
          <h2 className="text-base font-extrabold text-white flex items-center gap-2">
            <UserCheck className="h-4 w-4 text-lime-400" />
            Umpires ({umpires.length})
          </h2>

          <form
            onSubmit={handleAddUmpire}
            className="grid gap-2 sm:grid-cols-[1fr_150px_auto]"
          >
            <input
              type="text"
              required
              placeholder="Umpire name"
              value={uName}
              onChange={(e) => setUName(e.target.value)}
              className="rounded-xl border border-slate-700 bg-[#070B14] px-3 py-2 text-sm text-white"
            />
            <input
              type="text"
              placeholder="Code (auto if blank)"
              value={uCode}
              onChange={(e) => setUCode(e.target.value)}
              className="rounded-xl border border-slate-700 bg-[#070B14] px-3 py-2 font-mono text-xs uppercase text-white"
            />
            <button
              type="submit"
              disabled={!tournament}
              className="inline-flex items-center justify-center gap-1 rounded-xl bg-lime-400 px-3.5 py-2 text-xs font-extrabold text-slate-950 hover:bg-lime-300 disabled:opacity-40"
            >
              <Plus className="h-4 w-4" />
              Add Umpire
            </button>
          </form>

          {!tournament && (
            <p className="text-xs text-amber-300">
              Create a tournament above first to add umpires.
            </p>
          )}

          <div className="space-y-2 max-h-64 overflow-y-auto">
            {umpires.length === 0 ? (
              <p className="text-xs text-slate-400">No umpires added yet.</p>
            ) : (
              umpires.map((u) => (
                <div
                  key={u.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#070B14] px-3 py-2 text-xs"
                >
                  {editUmpireId === u.id ? (
                    <div className="flex flex-1 items-center gap-2">
                      <input
                        type="text"
                        value={editUmpireName}
                        onChange={(e) => setEditUmpireName(e.target.value)}
                        className="flex-1 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-white"
                      />
                      <input
                        type="text"
                        value={editUmpireCode}
                        onChange={(e) => setEditUmpireCode(e.target.value)}
                        placeholder="Special code"
                        className="w-28 rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono uppercase text-cyan-300"
                      />
                      <button
                        type="button"
                        onClick={() => void saveUmpireEdit(u.id)}
                        className="rounded bg-lime-400 p-1 text-slate-950"
                        aria-label="Save umpire"
                      >
                        <Check className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditUmpireId(null)}
                        className="rounded bg-slate-800 p-1 text-slate-300"
                        aria-label="Cancel umpire edit"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-white">{u.name}</span>
                        <span className="inline-flex items-center gap-1 rounded-md border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 font-mono text-[11px] font-bold text-cyan-300">
                          <KeyRound className="h-3 w-3" />
                          {u.accessCode}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard?.writeText(u.accessCode);
                            setCopiedId(u.id);
                            setTimeout(() => setCopiedId(null), 1500);
                          }}
                          className="rounded p-1 text-slate-400 hover:text-cyan-300"
                          title="Copy umpire code"
                          aria-label={`Copy code for ${u.name}`}
                        >
                          {copiedId === u.id ? (
                            <Check className="h-3 w-3 text-lime-400" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                        </button>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditUmpireId(u.id);
                            setEditUmpireName(u.name);
                            setEditUmpireCode(u.accessCode);
                          }}
                          className="rounded p-1.5 text-slate-400 hover:text-cyan-300"
                          aria-label={`Edit ${u.name}`}
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void removeUmpire(u.id)}
                          className="rounded p-1.5 text-slate-400 hover:text-rose-400"
                          aria-label={`Delete ${u.name}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* 4. Create Match */}
      <section className="rounded-2xl border border-slate-800 bg-[#0F172A] p-5 space-y-4">
        <h2 className="text-base font-extrabold text-white">
          Create Match (Player A vs Player B)
        </h2>
        {players.length < 2 ? (
          <p className="text-xs text-slate-400">
            Add at least 2 players to create a match.
          </p>
        ) : (
          <form
            onSubmit={handleCreateMatch}
            className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_150px_180px_auto] items-end"
          >
            <div>
              <label className="block text-xs font-bold text-cyan-300 mb-1">
                Player A
              </label>
              <select
                value={mPlayerA}
                onChange={(e) => setMPlayerA(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-[#070B14] px-3 py-2 text-sm text-white"
              >
                {players.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-rose-300 mb-1">
                Player B
              </label>
              <select
                value={mPlayerB}
                onChange={(e) => setMPlayerB(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-[#070B14] px-3 py-2 text-sm text-white"
              >
                {players.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-400 mb-1">
                Court (1–5)
              </label>
              <select
                value={mCourt}
                onChange={(e) => setMCourt(e.target.value)}
                aria-label="Court assignment"
                className="w-full rounded-xl border border-slate-700 bg-[#070B14] px-3 py-2 text-sm text-white"
              >
                {COURTS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-lime-300 mb-1">
                Umpire
              </label>
              <select
                value={mUmpireId}
                onChange={(e) => setMUmpireId(e.target.value)}
                aria-label="Assign umpire"
                className="w-full rounded-xl border border-slate-700 bg-[#070B14] px-3 py-2 text-sm text-white"
              >
                <option value="">Unassigned</option>
                {umpires.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="submit"
              className="rounded-xl bg-cyan-400 px-5 py-2.5 text-sm font-extrabold text-slate-950 hover:bg-cyan-300"
            >
              Create Match
            </button>
          </form>
        )}
      </section>

      {/* 5. Matches Table (Edit / Delete) */}
      <section className="rounded-2xl border border-slate-800 bg-[#0F172A] p-5 space-y-3">
        <h2 className="text-base font-extrabold text-white">
          Matches ({matches.length})
        </h2>

        <div className="space-y-2">
          {matches.map((m) => (
            <div
              key={m.id}
              className="rounded-xl border border-slate-800 bg-[#070B14] p-3 text-xs"
            >
              {editMatchId === m.id ? (
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_115px_140px_110px_auto] items-center">
                  <select
                    value={editMatchA}
                    onChange={(e) => setEditMatchA(e.target.value)}
                    className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-white"
                  >
                    {players.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={editMatchB}
                    onChange={(e) => setEditMatchB(e.target.value)}
                    className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-white"
                  >
                    {players.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={editMatchCourt}
                    onChange={(e) => setEditMatchCourt(e.target.value)}
                    className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-white"
                  >
                    {COURTS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                  <select
                    value={editMatchUmpireId}
                    onChange={(e) => setEditMatchUmpireId(e.target.value)}
                    className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-white"
                  >
                    <option value="">Unassigned</option>
                    {umpires.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={editMatchStatus}
                    onChange={(e) =>
                      setEditMatchStatus(e.target.value as MatchStatus)
                    }
                    className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-white"
                  >
                    <option value="UPCOMING">UPCOMING</option>
                    <option value="LIVE">LIVE</option>
                    <option value="FINISHED">FINISHED</option>
                  </select>
                  <div className="flex items-center gap-1 justify-end">
                    <button
                      type="button"
                      onClick={() => void saveMatchEdit(m.id)}
                      className="rounded bg-lime-400 p-1.5 text-slate-950"
                      aria-label="Save match"
                    >
                      <Check className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditMatchId(null)}
                      className="rounded bg-slate-800 p-1.5 text-slate-300"
                      aria-label="Cancel edit"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-slate-800 px-2 py-0.5 font-bold text-slate-200">
                      {m.court}
                    </span>
                    <span className="font-bold text-white text-sm">
                      {m.playerAName} vs {m.playerBName}
                    </span>
                    <span className="font-mono text-slate-300">
                      ({m.gamesWonA}–{m.gamesWonB} · {m.scoreA}–{m.scoreB})
                    </span>
                    {m.umpireName && (
                      <span className="rounded bg-lime-400/10 px-2 py-0.5 text-[11px] font-semibold text-lime-300 border border-lime-400/20">
                        {m.umpireName}
                      </span>
                    )}
                    <span className="rounded bg-slate-900 px-2 py-0.5 text-[10px] font-bold uppercase text-cyan-300 border border-slate-800">
                      {m.status}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <Link
                      href={`/umpire/${m.id}`}
                      className="font-bold text-cyan-400 hover:underline"
                    >
                      Score
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        setEditMatchId(m.id);
                        setEditMatchA(m.playerAId);
                        setEditMatchB(m.playerBId);
                        setEditMatchCourt(
                          (COURTS as readonly string[]).includes(m.court)
                            ? m.court
                            : COURTS[0]
                        );
                        setEditMatchUmpireId(m.umpireId ?? '');
                        setEditMatchStatus(m.status);
                      }}
                      className="rounded p-1.5 text-slate-400 hover:text-cyan-300"
                      aria-label="Edit match"
                    >
                      <Edit2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void removeMatch(m.id)}
                      className="rounded p-1.5 text-slate-400 hover:text-rose-400"
                      aria-label="Delete match"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
