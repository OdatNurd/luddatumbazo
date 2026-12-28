/******************************************************************************/


import { routeHandler, success, fail } from '@odatnurd/cf-requests';
import { validateZod } from '#legacyvalidator';

import { AssetDeleteSchema, AssetUpdateSchema } from '#schema/asset';

import { dbAssetDelete, dbAssetUpdateDescription } from "#db/asset";


/******************************************************************************/


/* Handle a request to delete a game asset from the database and from the
 * bucket.
 *
 * This requires only the key to delete, and will try to delete any associated
 * record from the database and from the bucket, without requiring that the
 * key is actually available in either. */
export const $delete = routeHandler(
  validateZod('json', AssetDeleteSchema),


  async (ctx) => {
    // Get the key to delete.
    const { key } = ctx.req.valid('json');

    // Drop any cached copy of the file. The file route caches its responses in
    // the default cache for ASSET_S_MAXAGE seconds, so without this a deleted
    // file can still be served until the cached response expires.
    const cachedFile = new URL(`/${key.replace(/^\/+/, '')}`, ctx.req.url);
    await caches.default.delete(new Request(cachedFile.href, { method: 'GET' }));

    // Delete from the database, in case there is a record for the key
    const rowsDeleted = await dbAssetDelete(ctx, key);

    // Check to see if this object exists in the bucket or not; if it is, then
    // delete it from the bucket before proceeding.
    const bucketCheck = await ctx.env.ASSETS.head(key);
    if (bucketCheck !== null) {
      await ctx.env.ASSETS.delete(key);
    }

    // If nothing was deleted from the database AND the key was not present in
    // the bucket, then report back an error to indicate that the delete was for
    // something that was completely nonexistent.
    if (rowsDeleted === 0 && bucketCheck === null) {
      return fail(ctx, `no such asset '${key}' found to delete`, 404);
    }

    // The delete did something, so return back an appropriate value.
    return success(ctx, `removed asset '${key}'`, {
      key,
      wasInDB: rowsDeleted !== 0,
      wasInBucket: bucketCheck !== null
    });
  }
);


/******************************************************************************/


/* Handle a request to change the description of an existing game asset without
 * uploading the file again.
 *
 * The asset is identified by its unique bucket key; only the description text
 * is changed, and the stored file is left untouched. */
export const $patch = routeHandler(
  validateZod('json', AssetUpdateSchema),

  async (ctx) => {
    const { key, description } = ctx.req.valid('json');

    const asset = await dbAssetUpdateDescription(ctx, key, description);
    if (asset === null) {
      return fail(ctx, `no such asset '${key}' found to update`, 404);
    }

    return success(ctx, `updated asset '${key}'`, asset);
  }
);


/******************************************************************************/