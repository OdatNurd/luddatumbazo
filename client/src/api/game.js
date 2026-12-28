/******************************************************************************/


import { raw, upload } from './fetch.js';


/******************************************************************************/


/* Gather the complete details for a game based on its numeric ID or its
 * unique textual slug.
 *
 * If a user is provided, then the primary household of that user is used to
 * determine any ownership and wishlist data for that particular game. */
async function gameDetails(user, game) {
  // Set household to undefined when the user is not specified, it does not have
  // a household, or the household has no slug.
  return raw.get(`/game/${game}`, {
      household: user?.household?.slug
    });
}


/******************************************************************************/


/* Gather the complete list of all games that are known to the system.
 *
 * The result is a list of short game details, including names, id values and
 * slugs. Each row also carries owned (a household of the current user owns
 * the game) and expansionOnly (the game has only expansion-side links). */
async function gameList() {
  return raw.get('/game/list');
}


/******************************************************************************/


/* Gather the expansions recorded for a game: the local games that expand it
 * and the BoardGameGeek-only entries that are not in the local database yet. */
async function gameExpansions(game) {
  return raw.get(`/game/data/expansions/list/${game}`);
}


/******************************************************************************/


/* Gather the complete list of game asset files that have been uploaded and
 * attached to the game whose slug or ID is provied. */
async function fileList(game) {
  return raw.get(`/asset/game/${game}/list`);
}


/******************************************************************************/


/* Upload a file and attach it to the game whose slug or ID is provided.
 *
 * The asset API takes one file per request. onProgress is called as the browser
 * sends the multipart body with { loaded, total } byte counts. */
async function fileUpload(game, file, { description = '', onProgress = undefined } = {}) {
  const form = new FormData();
  form.append('file', file);
  form.append('description', description);

  return upload(`/asset/game/${encodeURIComponent(game)}/upload`, form, { onProgress });
}


/******************************************************************************/


/* Change the description shown for a file asset without uploading the file
 * again; the asset is identified by its bucket key. */
async function fileUpdate(key, description) {
  return raw.patch('/asset', { key, description });
}


/******************************************************************************/


/* Delete the game asset with the given bucket key from the database and the
 * file bucket. */
async function fileDelete(key) {
  return raw.delete('/asset', { key });
}


/******************************************************************************/


/* Add a new game to the database from the data gathered by the game dialog.
 * The back end builds the slug from the primary name, stores the names and
 * metadata, and ingests the image URL into Cloudflare Images when that is
 * configured. */
async function gameAdd(game) {
  return raw.put('/game/data/details/add', game);
}


/******************************************************************************/


/* Export a composed object that collects the related API's together into a
 * single object based on the operations. */
export const game = {
  details: gameDetails,
  list: gameList,
  expansions: gameExpansions,
  add: gameAdd,
  assets: {
    list: fileList,
    upload: fileUpload,
    update: fileUpdate,
    remove: fileDelete
  }
}


/******************************************************************************/
