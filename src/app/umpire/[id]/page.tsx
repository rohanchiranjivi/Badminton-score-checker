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
  const { id } = await params;
  const [allowed, match] = await Promise.all([
    canScoreMatch(),
    getMatchById(id),
  ]);
  if (!match) notFound();

  return <UmpireScorerClient initialCanScore={allowed} initialMatch={match} />;
}
