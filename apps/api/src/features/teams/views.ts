import type { players, Row, teamInvites, teamMembers, teams, users } from '@overtime/db';
import type {
  PlayerSummary,
  TeamDetail,
  TeamMember,
  TeamPendingInvite,
  TeamRole,
  TeamSummary,
} from '@overtime/shared';
import { toRegion } from '../../faceit/regions';

export type MemberRow = {
  member: Row<typeof teamMembers>;
  user: Row<typeof users>;
  player: PlayerSummary | null;
};

export function toPlayerSummary(player: Row<typeof players>): PlayerSummary {
  return {
    nickname: player.nickname,
    avatarUrl: player.avatarUrl,
    country: player.country,
    cs2Level: player.cs2Level,
    cs2Elo: player.cs2Elo,
    cs2Region: toRegion(player.cs2Region),
  };
}

export function averageElo(
  members: { role: TeamRole; player: PlayerSummary | null }[],
): number | null {
  const elos = members.flatMap((m) =>
    m.role === 'player' && m.player?.cs2Elo != null ? [m.player.cs2Elo] : [],
  );
  if (elos.length === 0) return null;
  return Math.round(elos.reduce((sum, elo) => sum + elo, 0) / elos.length);
}

export function toTeamMember(row: MemberRow, captainUserId: string): TeamMember {
  return {
    userId: row.user.id,
    displayName: row.user.displayName,
    role: row.member.role,
    isCaptain: row.user.id === captainUserId,
    player: row.player,
    joinedAt: row.member.createdAt.toISOString(),
  };
}

export function toPendingInvite(
  invite: Row<typeof teamInvites>,
  invitee: Row<typeof users>,
): TeamPendingInvite {
  return {
    inviteId: invite.id,
    displayName: invitee.displayName,
    role: invite.role,
    expiresAt: invite.expiresAt.toISOString(),
  };
}

export function toTeamDetail(
  team: Row<typeof teams>,
  members: MemberRow[],
  pendingInvites: TeamPendingInvite[],
): TeamDetail {
  const views = members.map((row) => toTeamMember(row, team.captainUserId));
  return {
    id: team.id,
    name: team.name,
    tag: team.tag,
    avgElo: averageElo(views),
    members: views,
    pendingInvites,
  };
}

export function toTeamSummary(
  team: Row<typeof teams>,
  members: MemberRow[],
  userId: string,
): TeamSummary {
  const mine = members.find((row) => row.user.id === userId);
  if (!mine) throw new Error(`User ${userId} is not on team ${team.id}`);
  return {
    id: team.id,
    name: team.name,
    tag: team.tag,
    myRole: mine.member.role,
    isCaptain: team.captainUserId === userId,
    memberCount: members.length,
    avgElo: averageElo(members.map((row) => ({ role: row.member.role, player: row.player }))),
  };
}
