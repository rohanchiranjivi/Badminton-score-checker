import { isAdminAuthenticated } from '@/lib/auth';
import { getTournamentOverview } from '@/lib/db';
import { AdminClient } from '@/components/AdminClient';

export const dynamic = 'force-dynamic';

export default async function AdminPage() {
  const isAdmin = await isAdminAuthenticated();
  const overview = getTournamentOverview();

  return (
    <AdminClient
      key={isAdmin ? 'admin-authed' : 'admin-guest'}
      initialIsAdmin={isAdmin}
      initialTournament={overview.tournament}
      initialPlayers={overview.players}
      initialUmpires={overview.umpires}
      initialMatches={overview.matches}
    />
  );
}
