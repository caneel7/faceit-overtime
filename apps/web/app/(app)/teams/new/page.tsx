'use client';

import type { CreateTeamRequest } from '@overtime/shared';
import { CreateTeamPage } from '@overtime/ui';
import { useRouter } from 'next/navigation';
import { errorCodeOf } from '../../../../lib/api-client';
import { useSessionStore } from '../../../../lib/session-store';
import { useCreateTeam } from '../../../../lib/team-queries';
import { SiteHeader } from '../../../site-header';

export default function CreateTeamRoute() {
  const router = useRouter();
  const faceitConnected = useSessionStore((s) => s.me?.player != null);
  const create = useCreateTeam();

  function handleSubmit(values: CreateTeamRequest) {
    create.mutate(values, { onSuccess: ({ team }) => router.push(`/teams/${team.id}`) });
  }

  return (
    <CreateTeamPage
      header={<SiteHeader />}
      faceitConnected={faceitConnected}
      connectFaceitHref="/settings"
      onSubmit={handleSubmit}
      pending={create.isPending || create.isSuccess}
      error={errorCodeOf(create.error) === 'FACEIT_REQUIRED' ? 'faceit_required' : undefined}
    />
  );
}
