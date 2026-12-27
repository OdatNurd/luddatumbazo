/******************************************************************************/


import { routeHandler, success, fail } from '@odatnurd/cf-requests';

import { dbGameList } from '#db/game';


/******************************************************************************/


/* Return back the list of all known games. Each row notes whether the current
 * user's households own the game and whether it is recorded only as an
 * expansion. */
export const $get = routeHandler(
  async (ctx) => {
    const result = await dbGameList(ctx, ctx.get('userId'));

    return success(ctx, `found ${result.length} games`, result);
  }
);


/******************************************************************************/