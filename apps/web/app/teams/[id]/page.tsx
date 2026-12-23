'use client';

import type { ErrorCode, InviteCandidate, TeamDetail, TeamRole } from '@overtime/shared';
import {
  PageShell,
  Skeleton,
  TeamPage,
  type InviteMemberError,
  type TeamViewer,
} from '@overtime/ui';
import { notFound, useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import { UnexpectedError } from '../../../components/unexpected-error';
import { errorCodeOf } from '../../../lib/api-client';
import { useSessionStore } from '../../../lib/session-store';
import {
  MIN_SEARCH_LENGTH,
  useCandidates,
  useInviteMember,
  useLeaveTeam,
  useRemoveMember,
  useRevokeInvite,
  useTeam,
} from '../../../lib/team-queries';
import { SiteHeader } from '../../site-header';

const INVITE_ERRORS: Partial<Record<ErrorCode, InviteMemberError>> = {
  TEAM_FULL: 'team_full',
  ALREADY_MEMBER: 'already_member',
  ALREADY_INVITED: 'already_invited',
};

function viewerOf(team: TeamDetail, userId: string | undefined): TeamViewer {
  const member = team.members.find((m) => m.userId === userId);
  if (!member) return 'public';
  return member.isCaptain ? 'captain' : 'member';
}

export default function TeamRoute() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const userId = useSessionStore((s) => s.me?.user.id);
  const team = useTeam(id);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [query, setQuery] = useState('');
  const candidates = useCandidates(id, query);
  const [lastResults, setLastResults] = useState<InviteCandidate[] | null>(null);
  const invite = useInviteMember(id);
  const revoke = useRevokeInvite(id);
  const remove = useRemoveMember(id);
  const leave = useLeaveTeam(id);

  const found = candidates.data?.candidates;
  if (found && found !== lastResults) setLastResults(found);

  const loadError = errorCodeOf(team.error);
  if (loadError === 'NOT_FOUND' || loadError === 'VALIDATION_FAILED') notFound();

  if (!team.data) {
    return (
      <PageShell header={<SiteHeader />}>
        {team.isError ? (
          <UnexpectedError />
        ) : (
          <div className="grid gap-4" aria-busy="true">
            <Skeleton className="h-10 w-64" />
            <Skeleton className="h-64 w-full" />
          </div>
        )}
      </PageShell>
    );
  }

  function handleInviteOpenChange(open: boolean) {
    setInviteOpen(open);
    if (!open) {
      setQuery('');
      setLastResults(null);
      invite.reset();
    }
  }

  function handleInvite(values: { userId: string; role: TeamRole }) {
    invite.mutate(values, { onSuccess: () => handleInviteOpenChange(false) });
  }

  function handleLeave() {
    leave.mutate(undefined, { onSuccess: () => router.push('/teams') });
  }

  const inviteCode = errorCodeOf(invite.error);

  return (
    <TeamPage
      header={<SiteHeader />}
      team={team.data.team}
      viewer={viewerOf(team.data.team, userId)}
      viewerUserId={userId}
      now={new Date(team.dataUpdatedAt).toISOString()}
      inviteDialogOpen={inviteOpen}
      onInviteDialogOpenChange={handleInviteOpenChange}
      onSearch={setQuery}
      searchResults={query.length >= MIN_SEARCH_LENGTH ? lastResults : null}
      searching={candidates.isFetching}
      onInvite={handleInvite}
      invitePending={invite.isPending}
      inviteError={inviteCode ? INVITE_ERRORS[inviteCode] : undefined}
      onRemove={(memberId) => remove.mutate(memberId)}
      onLeave={handleLeave}
      onRevoke={(inviteId) => revoke.mutate(inviteId)}
    />
  );
}
