'use client';

import { MyTeamsPage, PageShell } from '@overtime/ui';
import { UnexpectedError } from '../../../components/unexpected-error';
import { useMyTeams } from '../../../lib/team-queries';
import { SiteHeader } from '../../site-header';

export default function MyTeamsRoute() {
  const teams = useMyTeams();

  if (teams.isError) {
    return (
      <PageShell header={<SiteHeader />}>
        <h1 className="text-2xl font-semibold tracking-tight">My teams</h1>
        <UnexpectedError />
      </PageShell>
    );
  }

  return (
    <MyTeamsPage
      header={<SiteHeader />}
      teams={teams.data?.teams ?? []}
      loading={teams.isPending}
      teamHref={(id) => `/teams/${id}`}
      createTeamHref="/teams/new"
    />
  );
}
