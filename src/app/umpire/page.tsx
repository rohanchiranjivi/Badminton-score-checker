import { getUmpireSession } from '@/lib/auth';
import { getTournamentOverview } from '@/lib/db';
import { UmpireHubClient } from '@/components/UmpireHubClient';

export const dynamic = 'force-dynamic';

export default async function UmpirePage() {
  const [session, overview] = await Promise.all([
    getUmpireSession(),
    getTournamentOverview(),
  ]);

  return (
    <UmpireHubClient
      key={session ? session.umpireId : 'umpire-guest'}
      initialSession={session}
      matches={overview.matches}
      tournamentName={overview.tournament?.name ?? 'Tournament'}
    />
  );
}
