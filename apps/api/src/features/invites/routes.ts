import {
  AcceptTeamInviteResponse,
  DeclineInviteResponse,
  InviteParams,
  InvitesResponse,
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
import { acceptTeamInvite, declineTeamInvite, loadMyInvites } from './service';

const security = [{ bearerAuth: [] }];

export const invites = new Hono<AppEnv>()
  .post(
    '/team/:id/accept',
    describeRoute({
      tags: ['invites'],
      summary: 'Accept a team invite',
      security,
      responses: {
        200: jsonContent(AcceptTeamInviteResponse, 'Joined the team'),
        ...errorResponses(
          'VALIDATION_FAILED',
          'UNAUTHENTICATED',
          'NOT_FOUND',
          'INVITE_CLOSED',
          'FACEIT_REQUIRED',
          'TEAM_FULL',
          'ALREADY_MEMBER',
        ),
      },
    }),
    requireAuth,
    validator('param', InviteParams),
    async (c) => {
      const team = await acceptTeamInvite(c.var.db, currentAuth(c).userId, c.req.valid('param').id);
      return respond(c, AcceptTeamInviteResponse, { team });
    },
  )
  .post(
    '/team/:id/decline',
    describeRoute({
      tags: ['invites'],
      summary: 'Decline a team invite',
      security,
      responses: {
        200: jsonContent(DeclineInviteResponse, 'Declined'),
        ...errorResponses('VALIDATION_FAILED', 'UNAUTHENTICATED', 'NOT_FOUND', 'INVITE_CLOSED'),
      },
    }),
    requireAuth,
    validator('param', InviteParams),
    async (c) => {
      await declineTeamInvite(c.var.db, currentAuth(c).userId, c.req.valid('param').id);
      return respond(c, DeclineInviteResponse, { status: 'declined' });
    },
  );

export const myInvites = new Hono<AppEnv>().get(
  '/',
  describeRoute({
    tags: ['invites'],
    summary: 'My open invites, newest first',
    security,
    responses: {
      200: jsonContent(InvitesResponse, 'Pending, unexpired invites'),
      ...errorResponses('UNAUTHENTICATED'),
    },
  }),
  requireAuth,
  async (c) => {
    const pending = await loadMyInvites(c.var.db, currentAuth(c).userId);
    return respond(c, InvitesResponse, { invites: pending });
  },
);
