import { NotFoundError, teamInvites, teamMembers, teams, users, type DbClient } from '@overtime/db';
import type { Invite, TeamSummary } from '@overtime/shared';
import { faceitRequired, inviteClosed, rethrowTeamConflict, teamFull } from '../teams/errors';
import { loadMyTeam, ROLE_LIMIT } from '../teams/service';

const inviteTeamAndInviter = {
  team: { schema: teams, field: teamInvites.teamId, reference: teams.id },
  inviter: { schema: users, field: teamInvites.invitedBy, reference: users.id },
};

export async function loadMyInvites(db: DbClient, userId: string): Promise<Invite[]> {
  const rows = await db.global.for(teamInvites, inviteTeamAndInviter).find({
    where: { userId, status: 'pending', 'expiresAt >': new Date() },
    relations: { team: 'inner', inviter: 'inner' },
    orderBy: { createdAt: 'desc' },
  });
  return rows.map((row) => ({
    kind: 'team',
    id: row.team_invites.id,
    team: { id: row.team.id, name: row.team.name, tag: row.team.tag },
    role: row.team_invites.role,
    invitedBy: row.inviter.displayName,
    expiresAt: row.team_invites.expiresAt.toISOString(),
    status: 'pending',
  }));
}

export async function acceptTeamInvite(
  db: DbClient,
  userId: string,
  inviteId: string,
): Promise<TeamSummary> {
  const teamId = await db.transaction(async (tx) => {
    const invite = await tx.global.for(teamInvites).findOne({ where: { id: inviteId, userId } });
    if (!invite) throw new NotFoundError();
    await tx.global.for(teams).getById(invite.teamId, { lock: 'update' });

    const now = new Date();
    if (invite.status !== 'pending' || invite.expiresAt <= now) throw inviteClosed();
    if (invite.role === 'player') {
      const user = await tx.global.for(users).getById(userId);
      if (!user.playerId) throw faceitRequired('Connect FACEIT to join a team as a player');
    }
    const members = await tx.global
      .for(teamMembers)
      .count({ where: { teamId: invite.teamId, role: invite.role } });
    if (members >= ROLE_LIMIT[invite.role]) throw teamFull(invite.role);

    const [accepted] = await tx.global
      .for(teamInvites)
      .updateWithWhere(
        { id: inviteId, userId, status: 'pending', 'expiresAt >': now },
        { status: 'accepted', respondedAt: now },
      );
    if (!accepted) throw inviteClosed();
    await tx.global
      .for(teamMembers)
      .insert({ teamId: invite.teamId, userId, role: invite.role })
      .catch(rethrowTeamConflict);
    return invite.teamId;
  });
  return loadMyTeam(db, teamId, userId);
}

export async function declineTeamInvite(
  db: DbClient,
  userId: string,
  inviteId: string,
): Promise<void> {
  const now = new Date();
  const [declined] = await db.global
    .for(teamInvites)
    .updateWithWhere(
      { id: inviteId, userId, status: 'pending', 'expiresAt >': now },
      { status: 'declined', respondedAt: now },
    );
  if (declined) return;
  const invite = await db.global.for(teamInvites).findOne({ where: { id: inviteId, userId } });
  throw invite ? inviteClosed() : new NotFoundError();
}
