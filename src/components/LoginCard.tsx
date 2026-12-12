'use client';

import { useState } from 'react';
import { KeyRound, LogIn } from 'lucide-react';
import type { UmpireSession } from '@/lib/auth';

export function LoginCard({
  role,
  title,
  subtitle,
  onSuccess,
}: {
  role: 'admin' | 'umpire';
  title: string;
  subtitle: string;
  onSuccess: (umpireSession?: UmpireSession) => void;
}) {
  const [password, setPassword] = useState('');
  const [umpireName, setUmpireName] = useState('');
  const [umpireCode, setUmpireCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const isUmpire = role === 'umpire';

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const payload = isUmpire
        ? { role: 'umpire', name: umpireName, code: umpireCode }
        : { role: 'admin', password };

      const res = await fetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Invalid login credentials.');
        return;
      }
      onSuccess(data.umpire as UmpireSession | undefined);
    } catch {
      setError('Could not connect to server.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="mx-auto max-w-md px-4 py-14">
      <div className="rounded-2xl border border-slate-800 bg-gradient-to-b from-[#0F172A] to-[#0B1120] p-6 sm:p-7 shadow-2xl space-y-5">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-cyan-400/15 text-cyan-300 border border-cyan-400/30">
            <KeyRound className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-extrabold text-white">{title}</h1>
            <p className="text-xs text-slate-400">{subtitle}</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {isUmpire ? (
            <>
              <div>
                <label
                  htmlFor="umpire-name-input"
                  className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5"
                >
                  Umpire Name
                </label>
                <input
                  id="umpire-name-input"
                  type="text"
                  required
                  autoFocus
                  value={umpireName}
                  onChange={(e) => setUmpireName(e.target.value)}
                  placeholder="Enter umpire name"
                  className="w-full rounded-xl border border-slate-700 bg-[#070B14] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="umpire-code-input"
                  className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5"
                >
                  Unique Login Code
                </label>
                <input
                  id="umpire-code-input"
                  type="text"
                  required
                  value={umpireCode}
                  onChange={(e) => setUmpireCode(e.target.value)}
                  placeholder="Enter unique code"
                  className="w-full rounded-xl border border-slate-700 bg-[#070B14] px-3.5 py-2.5 font-mono text-sm uppercase tracking-wider text-white placeholder:normal-case placeholder:font-sans placeholder:tracking-normal placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                />
              </div>
            </>
          ) : (
            <div>
              <label
                htmlFor="password-input"
                className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5"
              >
                Admin Password
              </label>
              <input
                id="password-input"
                type="password"
                required
                autoFocus
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter admin password"
                className="w-full rounded-xl border border-slate-700 bg-[#070B14] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
              />
            </div>
          )}

          {error && (
            <p className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full flex items-center justify-center gap-2 rounded-xl bg-cyan-400 py-2.5 text-sm font-extrabold text-slate-950 hover:bg-cyan-300 disabled:opacity-60 transition-colors"
          >
            <LogIn className="h-4 w-4" />
            {loading ? 'Signing in…' : 'Sign In'}
          </button>
        </form>
      </div>
    </main>
  );
}
