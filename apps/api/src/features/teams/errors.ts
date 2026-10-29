import { ConflictError } from '@overtime/db';
import type { TeamRole } from '@overtime/shared';
import { AppError } from '@overtime/shared/hono';

export function forbidden(message: string): AppError {
  return new AppError('FORBIDDEN', 403, message);
}

export function faceitRequired(message: string): AppError {
  return new AppError('FACEIT_REQUIRED', 409, message);
}

export function teamFull(role: TeamRole): AppError {
  return new AppError('TEAM_FULL', 409, `The team has no free ${role} slot`);
}

export function alreadyMember(): AppError {
  return new AppError('ALREADY_MEMBER', 409, "They're already on this team");
}

export function alreadyInvited(): AppError {
  return new AppError('ALREADY_INVITED', 409, 'They already have a pending invite to this team');
}

export function inviteClosed(): AppError {
  return new AppError('INVITE_CLOSED', 409, 'This invite is no longer open');
}

export function captainCannotLeave(): AppError {
  return new AppError('CAPTAIN_CANNOT_LEAVE', 409, "The captain can't leave or be removed");
}

export function rethrowTeamConflict(err: unknown): never {
  if (err instanceof ConflictError) {
    if (err.constraint === 'team_invites_open_key') throw alreadyInvited();
    if (err.constraint === 'team_members_team_user_key') throw alreadyMember();
  }
  throw err;
}
