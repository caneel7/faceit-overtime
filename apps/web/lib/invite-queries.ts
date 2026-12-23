import { AcceptTeamInviteResponse, DeclineInviteResponse, InvitesResponse } from '@overtime/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, request } from './api-client';
import { useSessionStore } from './session-store';
import { teamKeys } from './team-queries';

const INVITES_REFRESH_MS = 60_000;

export const inviteKeys = {
  mine: ['invites'] as const,
};

export function useMyInvites() {
  const signedIn = useSessionStore((s) => s.status === 'signed_in');
  return useQuery({
    queryKey: inviteKeys.mine,
    queryFn: () => request(api.api.me.invites.$get(), InvitesResponse),
    enabled: signedIn,
    refetchInterval: INVITES_REFRESH_MS,
    refetchOnWindowFocus: true,
  });
}

export function useAcceptInvite() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      request(
        api.api.invites.team[':id'].accept.$post({ param: { id } }),
        AcceptTeamInviteResponse,
      ),
    onSuccess: ({ team }) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: teamKeys.mine }),
        queryClient.invalidateQueries({ queryKey: teamKeys.team(team.id), exact: true }),
      ]),
    onSettled: () => queryClient.invalidateQueries({ queryKey: inviteKeys.mine }),
  });
}

export function useDeclineInvite() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      request(api.api.invites.team[':id'].decline.$post({ param: { id } }), DeclineInviteResponse),
    onSettled: () => queryClient.invalidateQueries({ queryKey: inviteKeys.mine }),
  });
}
