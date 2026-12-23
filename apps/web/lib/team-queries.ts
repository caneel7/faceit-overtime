import {
  CandidatesResponse,
  InviteMemberResponse,
  LeaveTeamResponse,
  MyTeamsResponse,
  RemoveMemberResponse,
  RevokeInviteResponse,
  TeamResponse,
  type CreateTeamRequest,
  type InviteMemberRequest,
} from '@overtime/shared';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, request } from './api-client';
import { useSessionStore } from './session-store';

export const MIN_SEARCH_LENGTH = 2;

export const teamKeys = {
  mine: ['teams', 'mine'] as const,
  team: (id: string) => ['teams', id] as const,
  candidates: (id: string, q: string) => ['teams', id, 'candidates', q] as const,
};

export function useMyTeams() {
  const signedIn = useSessionStore((s) => s.status === 'signed_in');
  return useQuery({
    queryKey: teamKeys.mine,
    queryFn: () => request(api.api.me.teams.$get(), MyTeamsResponse),
    enabled: signedIn,
  });
}

export function useTeam(id: string) {
  const sessionKnown = useSessionStore((s) => s.status !== 'unknown');
  return useQuery({
    queryKey: teamKeys.team(id),
    queryFn: () => request(api.api.teams[':id'].$get({ param: { id } }), TeamResponse),
    enabled: sessionKnown,
  });
}

export function useCandidates(id: string, q: string) {
  return useQuery({
    queryKey: teamKeys.candidates(id, q),
    queryFn: () =>
      request(
        api.api.teams[':id'].candidates.$get({ param: { id }, query: { q } }),
        CandidatesResponse,
      ),
    enabled: q.length >= MIN_SEARCH_LENGTH,
    placeholderData: keepPreviousData,
    retry: false,
  });
}

function useRefreshTeam(id: string) {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: teamKeys.team(id), exact: true }),
      queryClient.invalidateQueries({ queryKey: teamKeys.mine }),
    ]);
}

export function useCreateTeam() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (json: CreateTeamRequest) => request(api.api.teams.$post({ json }), TeamResponse),
    onSuccess: (data) => {
      queryClient.setQueryData(teamKeys.team(data.team.id), data);
      return queryClient.invalidateQueries({ queryKey: teamKeys.mine });
    },
  });
}

export function useInviteMember(id: string) {
  const refresh = useRefreshTeam(id);
  return useMutation({
    mutationFn: (json: InviteMemberRequest) =>
      request(api.api.teams[':id'].invites.$post({ param: { id }, json }), InviteMemberResponse),
    onSettled: refresh,
  });
}

export function useRevokeInvite(id: string) {
  const refresh = useRefreshTeam(id);
  return useMutation({
    mutationFn: (inviteId: string) =>
      request(
        api.api.teams[':id'].invites[':inviteId'].$delete({ param: { id, inviteId } }),
        RevokeInviteResponse,
      ),
    onSettled: refresh,
  });
}

export function useRemoveMember(id: string) {
  const refresh = useRefreshTeam(id);
  return useMutation({
    mutationFn: (userId: string) =>
      request(
        api.api.teams[':id'].members[':userId'].$delete({ param: { id, userId } }),
        RemoveMemberResponse,
      ),
    onSettled: refresh,
  });
}

export function useLeaveTeam(id: string) {
  const refresh = useRefreshTeam(id);
  return useMutation({
    mutationFn: () =>
      request(api.api.teams[':id'].leave.$post({ param: { id } }), LeaveTeamResponse),
    onSettled: refresh,
  });
}
