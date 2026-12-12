import { notFound } from 'next/navigation';
import { canScoreMatch } from '@/lib/auth';
import { getMatchById } from '@/lib/db';
import { UmpireScorerClient } from '@/components/UmpireScorerClient';

export const dynamic = 'force-dynamic';

export default async function UmpireMatchPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const [{ id }, allowed] = await Promise.all([params, canScoreMatch()]);
  const match = getMatchById(id);
  if (!match) notFound();

  return <UmpireScorerClient initialCanScore={allowed} initialMatch={match} />;
}
