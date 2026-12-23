import {
  NotFoundError,
  players,
  teamInvites,
  teamMembers,
  teams,
  users,
  type DbClient,
} from '@overtime/db';
import {
  Email,
  TEAM_MAX_COACHES,
  TEAM_MAX_PLAYERS,
  type CreateTeamRequest,
  type InviteCandidate,
  type InviteMemberRequest,
  type TeamDetail,
  type TeamPendingInvite,
  type TeamRole,
  type TeamSummary,
} from '@overtime/shared';
import type { Bindings } from '../../env';
import { emailHmac } from '../auth/password-service';
import { requireCaptain, requireMember } from './access';
import {
  alreadyInvited,
  alreadyMember,
  captainCannotLeave,
  faceitRequired,
  forbidden,
  inviteClosed,
  rethrowTeamConflict,
  teamFull,
} from './errors';
import {
  toPendingInvite,
  toPlayerSummary,
  toTeamDetail,
  toTeamSummary,
  type MemberRow,
} from './views';

export const ROLE_LIMIT: Record<TeamRole, number> = {
  player: TEAM_MAX_PLAYERS,
  coach: TEAM_MAX_COACHES,
};
export const INVITE_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000;
const CANDIDATE_LIMIT = 10;

const memberUser = {
  user: { schema: users, field: teamMembers.userId, reference: users.id },
};
const inviteUser = {
  user: { schema: users, field: teamInvites.userId, reference: users.id },
};
const playerUser = {
  user: { schema: users, field: players.id, reference: users.playerId },
};

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`);
}

export async function membersOf(db: DbClient, teamIds: string[]): Promise<MemberRow[]> {
  if (teamIds.length === 0) return [];
  const rows = await db.global.for(teamMembers, memberUser).find({
    where: { 'teamId IN': teamIds },
    relations: { user: 'inner' },
    orderBy: { createdAt: 'asc' },
  });
  const playerIds = rows.flatMap((row) => (row.user.playerId ? [row.user.playerId] : []));
  const playerRows =
    playerIds.length > 0
      ? await db.global.for(players).find({ where: { 'id IN': playerIds } })
      : [];
  const summaries = new Map(playerRows.map((player) => [player.id, toPlayerSummary(player)]));
  return rows.map((row) => ({
    member: row.team_members,
    user: row.user,
    player: row.user.playerId ? (summaries.get(row.user.playerId) ?? null) : null,
  }));
}

async function pendingInvitesOf(db: DbClient, teamId: string): Promise<TeamPendingInvite[]> {
  const rows = await db.global.for(teamInvites, inviteUser).find({
    where: { teamId, status: 'pending', 'expiresAt >': new Date() },
    relations: { user: 'inner' },
    orderBy: { createdAt: 'asc' },
  });
  return rows.map((row) => toPendingInvite(row.team_invites, row.user));
}

export async function loadTeam(
  db: DbClient,
  teamId: string,
  viewerId: string | null,
): Promise<TeamDetail> {
  const team = await db.global.for(teams).getById(teamId);
  const members = await membersOf(db, [teamId]);
  const pending = viewerId === team.captainUserId ? await pendingInvitesOf(db, teamId) : [];
  return toTeamDetail(team, members, pending);
}

export async function loadMyTeams(db: DbClient, userId: string): Promise<TeamSummary[]> {
  const mine = await db.global.for(teamMembers).find({ where: { userId } });
  const teamIds = mine.map((row) => row.teamId);
  if (teamIds.length === 0) return [];
  const teamRows = await db.global
    .for(teams)
    .find({ where: { 'id IN': teamIds }, orderBy: { name: 'asc' } });
  const members = await membersOf(db, teamIds);
  return teamRows.flatMap((team) => {
    const summary = toTeamSummary(
      team,
      members.filter((row) => row.member.teamId === team.id),
      userId,
    );
    return summary ? [summary] : [];
  });
}

export async function loadMyTeam(
  db: DbClient,
  teamId: string,
  userId: string,
): Promise<TeamSummary> {
  const team = await db.global.for(teams).getById(teamId);
  const summary = toTeamSummary(team, await membersOf(db, [teamId]), userId);
  if (!summary) throw new NotFoundError();
  return summary;
}

export async function createTeam(
  db: DbClient,
  userId: string,
  input: CreateTeamRequest,
): Promise<TeamDetail> {
  const user = await db.global.for(users).getById(userId);
  if (input.role === 'player' && !user.playerId) {
    throw faceitRequired('Connect FACEIT to join a team as a player');
  }
  const team = await db.transaction(async (tx) => {
    const created = await tx.global
      .for(teams)
      .insert({ name: input.name, tag: input.tag, captainUserId: userId, createdBy: userId });
    await tx.global.for(teamMembers).insert({ teamId: created.id, userId, role: input.role });
    return created;
  });
  return loadTeam(db, team.id, userId);
}

export async function findCandidates(
  db: DbClient,
  env: Bindings,
  captainId: string,
  teamId: string,
  query: string,
): Promise<InviteCandidate[]> {
  await requireCaptain(db, captainId, teamId);

  if (query.includes('@')) {
    const email = Email.safeParse(query);
    if (!email.success) return [];
    const user = await db.global.for(users).findOne({
      where: {
        emailHmac: await emailHmac(env, email.data),
        'emailVerifiedAt NOTNULL': true,
        'id !=': captainId,
      },
    });
    if (!user) return [];
    const player = user.playerId
      ? await db.global.for(players).findOne({ where: { id: user.playerId } })
      : undefined;
    return [
      {
        userId: user.id,
        displayName: user.displayName,
        player: player ? toPlayerSummary(player) : null,
      },
    ];
  }

  const rows = await db.global.for(players, playerUser).find({
    where: { 'nickname ILIKE': `${escapeLike(query)}%`, user: { 'id !=': captainId } },
    relations: { user: 'inner' },
    orderBy: { nickname: 'asc' },
    limit: CANDIDATE_LIMIT,
  });
  return rows.map((row) => ({
    userId: row.user.id,
    displayName: row.user.displayName,
    player: toPlayerSummary(row.players),
  }));
}

export async function sendInvite(
  db: DbClient,
  captainId: string,
  teamId: string,
  input: InviteMemberRequest,
): Promise<TeamPendingInvite> {
  return db.transaction(async (tx) => {
    await requireCaptain(tx, captainId, teamId, { lock: 'update' });
    const invitee = await tx.global.for(users).getById(input.userId);
    if (input.role === 'player' && !invitee.playerId) {
      throw faceitRequired('They need FACEIT connected to join as a player');
    }

    const now = new Date();
    const pair = { teamId, userId: input.userId };
    await tx.global
      .for(teamInvites)
      .updateWithWhere({ ...pair, status: 'pending', 'expiresAt <=': now }, { status: 'expired' });
    if (await tx.global.for(teamMembers).findOne({ where: pair })) throw alreadyMember();
    if (await tx.global.for(teamInvites).findOne({ where: { ...pair, status: 'pending' } })) {
      throw alreadyInvited();
    }

    const members = await tx.global.for(teamMembers).count({ where: { teamId, role: input.role } });
    const open = await tx.global.for(teamInvites).count({
      where: { teamId, role: input.role, status: 'pending', 'expiresAt >': now },
    });
    if (members + open >= ROLE_LIMIT[input.role]) throw teamFull(input.role);

    const invite = await tx.global
      .for(teamInvites)
      .insert({
        ...pair,
        role: input.role,
        status: 'pending',
        invitedBy: captainId,
        expiresAt: new Date(now.getTime() + INVITE_LIFETIME_MS),
      })
      .catch(rethrowTeamConflict);
    return toPendingInvite(invite, invitee);
  });
}

export async function revokeInvite(
  db: DbClient,
  captainId: string,
  teamId: string,
  inviteId: string,
): Promise<void> {
  await requireCaptain(db, captainId, teamId);
  const invite = await db.global.for(teamInvites).findOne({ where: { id: inviteId, teamId } });
  if (!invite) throw new NotFoundError();
  const now = new Date();
  const [revoked] = await db.global
    .for(teamInvites)
    .updateWithWhere(
      { id: inviteId, status: 'pending', 'expiresAt >': now },
      { status: 'revoked', respondedAt: now },
    );
  if (!revoked) throw inviteClosed();
}

export async function removeMember(
  db: DbClient,
  captainId: string,
  teamId: string,
  userId: string,
): Promise<void> {
  const team = await requireCaptain(db, captainId, teamId);
  if (userId === team.captainUserId) throw captainCannotLeave();
  const [removed] = await db.global.for(teamMembers).softDeleteWithWhere({ teamId, userId });
  if (!removed) throw new NotFoundError();
}

export async function leaveTeam(db: DbClient, userId: string, teamId: string): Promise<void> {
  const { team, member } = await requireMember(db, userId, teamId);
  if (team.captainUserId === userId) throw captainCannotLeave();
  const [left] = await db.global.for(teamMembers).softDeleteWithWhere({ id: member.id });
  if (!left) throw forbidden("You're not on this team");
}
