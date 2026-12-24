/******************************************************************************/


import { routeHandler, success, fail } from '@odatnurd/cf-requests';
import { validateZod } from '#legacyvalidator';

import { SessionIDSchema } from '#schema/session';

import { dbSessionDetails, dbSessionResume } from '#db/session';


/******************************************************************************/


/* Resume a paused open session report. The active pause is added to the
 * report's break total and cleared; only the reporter or a user participant of
 * an open session may use this action, and closed reports cannot be resumed.
 * The refreshed report details are returned so the client can reload in one
 * step. */
export const $post = routeHandler(
  validateZod('param', SessionIDSchema),

  async (ctx) => {
    const { sessionId } = ctx.req.valid('param');
    const actorId = ctx.get('userId');

    const session = await dbSessionDetails(ctx, sessionId, actorId);
    if (session === null) {
      return fail(ctx, `no such session ${sessionId}`, 404);
    }

    if (session.canEdit !== true) {
      return fail(ctx, `you do not have permission to edit session ${sessionId}`, 403);
    }

    if (session.isOpen !== true) {
      return fail(ctx, `session ${sessionId} is closed and cannot be resumed`, 409);
    }

    const result = await dbSessionResume(ctx, sessionId, actorId);
    if (result === null) {
      return fail(ctx, `no such session ${sessionId}`, 404);
    }

    // A concurrent close between the check and the update leaves the session
    // unchanged; report the conflict rather than claiming it resumed.
    if (result.isOpen !== true) {
      return fail(ctx, `session ${sessionId} is closed and cannot be resumed`, 409);
    }

    return success(ctx, `resumed session ${sessionId}`, result);
  }
);


/******************************************************************************/
