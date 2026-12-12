import { getTournamentOverview } from '@/lib/db';
import { PublicScoresClient } from '@/components/PublicScoresClient';

export const dynamic = 'force-dynamic';

export default function PublicScoresPage() {
  const overview = getTournamentOverview();

  return (
    <PublicScoresClient
      initialData={{
        tournament: overview.tournament,
        matches: overview.matches,
      }}
    />
  );
}
