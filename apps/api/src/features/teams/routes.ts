import {
  CandidatesQuery,
  CandidatesResponse,
  CreateTeamRequest,
  InviteMemberRequest,
  InviteMemberResponse,
  LeaveTeamResponse,
  MyTeamsResponse,
  RemoveMemberResponse,
  RevokeInviteResponse,
  TeamInviteParams,
  TeamMemberParams,
  TeamParams,
  TeamResponse,
} from '@overtime/shared';
import {
  describeRoute,
  errorResponses,
  jsonContent,
  respond,
  validator,
} from '@overtime/shared/hono';
import { Hono } from 'hono';
import type { AppEnv } from '../../env';
import { currentAuth, requireAuth } from '../../middleware/auth';
import { limit } from '../../middleware/rate-limit';
import {
  createTeam,
  findCandidates,
  leaveTeam,
  loadMyTeams,
  loadTeam,
  removeMember,
  revokeInvite,
  sendInvite,
} from './service';

const security = [{ bearerAuth: [] }];

export const teams = new Hono<AppEnv>()
  .post(
    '/',
    describeRoute({
      tags: ['teams'],
      summary: 'Create a team; the creator becomes captain',
      security,
      responses: {
        201: jsonContent(TeamResponse, 'The new team'),
        ...errorResponses(
          'VALIDATION_FAILED',
          'UNAUTHENTICATED',
          'FACEIT_REQUIRED',
          'RATE_LIMITED',
        ),
      },
    }),
    requireAuth,
    validator('json', CreateTeamRequest),
    async (c) => {
      const { userId } = currentAuth(c);
      await limit(c, c.env.USER_LIMITER, `create-team:${userId}`);
      const team = await createTeam(c.var.db, userId, c.req.valid('json'));
      return respond(c, TeamResponse, { team }, 201);
    },
  )
  .get(
    '/:id',
    describeRoute({
      tags: ['teams'],
      summary: 'A team with its members',
      description: 'Public. Pending invites are included only for the captain.',
      responses: {
        200: jsonContent(TeamResponse, 'The team'),
        ...errorResponses('VALIDATION_FAILED', 'NOT_FOUND'),
      },
    }),
    validator('param', TeamParams),
    async (c) => {
      const team = await loadTeam(c.var.db, c.req.valid('param').id, c.var.auth?.userId ?? null);
      return respond(c, TeamResponse, { team });
    },
  )
  .get(
    '/:id/candidates',
    describeRoute({
      tags: ['teams'],
      summary: 'Find users to invite, by FACEIT nickname prefix or exact email',
      security,
      responses: {
        200: jsonContent(CandidatesResponse, 'Up to 10 users'),
        ...errorResponses(
          'VALIDATION_FAILED',
          'UNAUTHENTICATED',
          'FORBIDDEN',
          'NOT_FOUND',
          'RATE_LIMITED',
        ),
      },
    }),
    requireAuth,
    validator('param', TeamParams),
    validator('query', CandidatesQuery),
    async (c) => {
      const { userId } = currentAuth(c);
      await limit(c, c.env.USER_LIMITER, `candidates:${userId}`);
      const candidates = await findCandidates(
        c.var.db,
        c.env,
        userId,
        c.req.valid('param').id,
        c.req.valid('query').q,
      );
      return respond(c, CandidatesResponse, { candidates });
    },
  )
  .post(
    '/:id/invites',
    describeRoute({
      tags: ['teams'],
      summary: 'Invite a user as a player or the coach',
      security,
      responses: {
        201: jsonContent(InviteMemberResponse, 'The pending invite'),
        ...errorResponses(
          'VALIDATION_FAILED',
          'UNAUTHENTICATED',
          'FORBIDDEN',
          'NOT_FOUND',
          'FACEIT_REQUIRED',
          'TEAM_FULL',
          'ALREADY_MEMBER',
          'ALREADY_INVITED',
        ),
      },
    }),
    requireAuth,
    validator('param', TeamParams),
    validator('json', InviteMemberRequest),
    async (c) => {
      const pendingInvite = await sendInvite(
        c.var.db,
        currentAuth(c).userId,
        c.req.valid('param').id,
        c.req.valid('json'),
      );
      return respond(c, InviteMemberResponse, { pendingInvite }, 201);
    },
  )
  .delete(
    '/:id/invites/:inviteId',
    describeRoute({
      tags: ['teams'],
      summary: 'Revoke a pending invite',
      security,
      responses: {
        200: jsonContent(RevokeInviteResponse, 'Revoked'),
        ...errorResponses(
          'VALIDATION_FAILED',
          'UNAUTHENTICATED',
          'FORBIDDEN',
          'NOT_FOUND',
          'INVITE_CLOSED',
        ),
      },
    }),
    requireAuth,
    validator('param', TeamInviteParams),
    async (c) => {
      const { id, inviteId } = c.req.valid('param');
      await revokeInvite(c.var.db, currentAuth(c).userId, id, inviteId);
      return respond(c, RevokeInviteResponse, { status: 'revoked' });
    },
  )
  .delete(
    '/:id/members/:userId',
    describeRoute({
      tags: ['teams'],
      summary: 'Remove a member',
      security,
      responses: {
        200: jsonContent(RemoveMemberResponse, 'Removed'),
        ...errorResponses(
          'VALIDATION_FAILED',
          'UNAUTHENTICATED',
          'FORBIDDEN',
          'NOT_FOUND',
          'CAPTAIN_CANNOT_LEAVE',
        ),
      },
    }),
    requireAuth,
    validator('param', TeamMemberParams),
    async (c) => {
      const { id, userId } = c.req.valid('param');
      await removeMember(c.var.db, currentAuth(c).userId, id, userId);
      return respond(c, RemoveMemberResponse, { status: 'removed' });
    },
  )
  .post(
    '/:id/leave',
    describeRoute({
      tags: ['teams'],
      summary: 'Leave a team',
      security,
      responses: {
        200: jsonContent(LeaveTeamResponse, 'Left'),
        ...errorResponses(
          'VALIDATION_FAILED',
          'UNAUTHENTICATED',
          'FORBIDDEN',
          'NOT_FOUND',
          'CAPTAIN_CANNOT_LEAVE',
        ),
      },
    }),
    requireAuth,
    validator('param', TeamParams),
    async (c) => {
      await leaveTeam(c.var.db, currentAuth(c).userId, c.req.valid('param').id);
      return respond(c, LeaveTeamResponse, { status: 'left' });
    },
  );

export const myTeams = new Hono<AppEnv>().get(
  '/',
  describeRoute({
    tags: ['teams'],
    summary: "Teams I'm on",
    security,
    responses: {
      200: jsonContent(MyTeamsResponse, 'My teams, by name'),
      ...errorResponses('UNAUTHENTICATED'),
    },
  }),
  requireAuth,
  async (c) => {
    const mine = await loadMyTeams(c.var.db, currentAuth(c).userId);
    return respond(c, MyTeamsResponse, { teams: mine });
  },
);
