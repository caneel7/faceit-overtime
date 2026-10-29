import { teamMembers, teams, type DbClient, type Row } from '@overtime/db';
import { forbidden } from './errors';

export async function requireCaptain(
  db: DbClient,
  userId: string,
  teamId: string,
  opts: { lock?: 'update' } = {},
): Promise<Row<typeof teams>> {
  const team = await db.global.for(teams).getById(teamId, opts);
  if (team.captainUserId !== userId) throw forbidden('Only the team captain can do that');
  return team;
}

export async function requireMember(
  db: DbClient,
  userId: string,
  teamId: string,
): Promise<{ team: Row<typeof teams>; member: Row<typeof teamMembers> }> {
  const team = await db.global.for(teams).getById(teamId);
  const member = await db.global.for(teamMembers).findOne({ where: { teamId, userId } });
  if (!member) throw forbidden("You're not on this team");
  return { team, member };
}
