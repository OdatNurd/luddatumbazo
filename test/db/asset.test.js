import { Collection, $check, $ } from "@axel669/aegis";

import { dbAssetUpdateDescription } from '#db/asset';


/******************************************************************************/


export default Collection`Game Asset Database`({
  "dbAssetUpdateDescription": async ({ runScope: ctx }) => {
    await ctx.env.DB.batch([
      ctx.env.DB.prepare(`DROP TABLE IF EXISTS GameAssets`),
      ctx.env.DB.prepare(`
        CREATE TABLE GameAssets (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          gameId INTEGER NOT NULL,
          mimetype TEXT NOT NULL,
          filename TEXT NOT NULL,
          description TEXT NOT NULL,
          createdAt TIME NOT NULL,
          updatedAt TIME DEFAULT(NULL),
          bucketKey TEXT UNIQUE NOT NULL
        )
      `),
      ctx.env.DB.prepare(`
        INSERT INTO GameAssets
          (id, gameId, mimetype, filename, description, createdAt, updatedAt, bucketKey)
        VALUES
          (1, 13, 'application/pdf', 'rules.pdf', 'Game Rules',
           '2024-07-11T22:23:05.592Z', '2024-08-01T00:00:00.000Z',
           'files/game/ark-nova/rules.pdf')
      `)
    ]);

    await $check`should change the description and return the updated record`
      .value(await dbAssetUpdateDescription(
        ctx, 'files/game/ark-nova/rules.pdf', 'Revised Rules'
      ))
      .isObject()
      .eq($.description, 'Revised Rules')
      .eq($.filename, 'rules.pdf')
      .eq($.updatedAt, '2024-08-01T00:00:00.000Z');

    const rows = await ctx.env.DB.prepare(`
      SELECT description FROM GameAssets WHERE id = 1
    `).all();

    await $check`should persist the new description in the database`
      .value(rows.results[0])
      .isObject()
      .eq($.description, 'Revised Rules');

    await $check`should return null for an unknown asset key`
      .value(await dbAssetUpdateDescription(ctx, 'files/game/none/missing.pdf', 'Other'))
      .eq($, null);
  },
});


/******************************************************************************/
