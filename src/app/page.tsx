import { getTournamentOverview } from '@/lib/db';
import { PublicScoresClient } from '@/components/PublicScoresClient';

export const dynamic = 'force-dynamic';

export default async function PublicScoresPage() {
  const overview = await getTournamentOverview();

  return (
    <PublicScoresClient
      initialData={{
        tournament: overview.tournament,
        matches: overview.matches,
      }}
    />
  );
}
