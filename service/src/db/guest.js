/******************************************************************************/


import { getDBResult, makeDisplayName } from '#db/common';


/******************************************************************************/


/* This takes an array of guest user record objects and tries to insert records
 * for any guest user that does not already appear in the table. For our
 * purposes here, the first and last name fields uniquely identify a user.
 *
 * Any new guests will be added and any existing guests will be skipped over.
 *
 * The result is a list of objects, including their ID values, which exist. This
 * will include not only new users but also any that previously existed. */
export async function dbGuestUpdate(ctx, inputGuestList) {
  // The input data is pre-validated to contain first and last names; it can
  // never contain a name field (which we must make). Depending on the source of
  // the data, it might not have a displayName in it (for example when a guest
  // is implicitly inserted because they appear in a session report).
  //
  // Here we make sure that the name field exists, and that the display name is
  // provided if it's missing.
  const guests = inputGuestList.map(guest => {
    guest.name = `${guest.firstName} ${guest.lastName}`;
    if (guest.displayName === undefined) {
      guest.displayName = makeDisplayName(guest.firstName, guest.lastName);
    }
    return guest;
  });

  // Names identify a guest, and the name columns are COLLATE NOCASE, so two
  // spellings that differ only in case are the same person. Collapse repeated
  // names first so a repeated entry cannot insert the same guest twice.
  const nameKey = guest => `${guest.firstName} ${guest.lastName}`.toLowerCase();
  const wanted = [];
  const seen = new Set();
  for (const guest of guests) {
    const key = nameKey(guest);
    if (seen.has(key) === false) {
      seen.add(key);
      wanted.push({
        firstName: guest.firstName,
        lastName: guest.lastName,
        displayName: guest.displayName
      });
    }
  }

  if (wanted.length === 0) {
    return [];
  }

  // Look up every requested name in one bound query. The comparison uses the
  // column's NOCASE collation so an existing "Donna Martin" is found for
  // "donna martin", and the names are passed as a bound JSON parameter so a
  // name with an apostrophe is just data.
  const lookupExisting = () => ctx.env.DB.prepare(`
    SELECT id, firstName, lastName, displayName, name FROM GuestUser
     WHERE EXISTS (
       SELECT 1
         FROM json_each(?1) AS wanted
        WHERE GuestUser.firstName = json_extract(wanted.value, '$.firstName') COLLATE NOCASE
          AND GuestUser.lastName = json_extract(wanted.value, '$.lastName') COLLATE NOCASE
     )
  `).bind(JSON.stringify(wanted)).all();

  const existing = getDBResult('dbGuestUpdate', 'find_existing', await lookupExisting());

  // Anything not already present needs a new row.
  const existingKeys = new Set(existing.map(record => nameKey(record)));
  const missing = wanted.filter(name => existingKeys.has(nameKey(name)) === false);

  if (missing.length > 0) {
    const insertNew = ctx.env.DB.prepare(`
      INSERT INTO GuestUser (firstName, lastName, displayName) VALUES (?1, ?2, ?3)
    `);
    const insertBatch = missing.map(name => insertNew.bind(
      name.firstName, name.lastName, name.displayName));

    const batched = await ctx.env.DB.batch(insertBatch);
    getDBResult('dbGuestUpdate', 'insert_guest', batched);
  }

  // Read back all requested names so every returned record carries its id and
  // stored names.
  if (missing.length === 0) {
    return existing;
  }

  return getDBResult('dbGuestUpdate', 'final_lookup', await lookupExisting());
}


/******************************************************************************/


/* Query for the complete list of items of the given metadata type.
 *
 * This always results in a list of items, though that list may be empty.
 *
 * This may raise exceptions if there are issues talking to the database, or if
 * the metaType is not valid. */
export async function dbGuestList(ctx, inputGuestList) {
  // Try to find all metadata item of this type.
  const guests = await ctx.env.DB.prepare(`
    SELECT id, firstName, lastName, displayName, name from GuestUser
     ORDER BY name COLLATE NOCASE
  `).all();

  return getDBResult('dbGuestList', 'find_guests', guests);
}


/******************************************************************************/


/* Delete from the Metadata list all of the metadata entries of the provided
 * metaType that are not being referenced by any game currently in the system.
 *
 * This may raise exceptions if there are issues talking to the database, or if
 * the metaType is not valid. */
export async function dbGuestPurge(ctx, doPurge) {
  // Find all of the unused guest entries
  const findSQL = `
    SELECT id, firstName, lastName, displayName, name FROM GuestUser
     WHERE id NOT IN
         (SELECT DISTINCT guestId FROM SessionReportPlayer WHERE guestId IS NOT NULL)
  `;

  // Find and remove all of the unused guest entries
  const purgeSQL = `
    DELETE FROM GuestUser
     WHERE id NOT IN
         (SELECT DISTINCT guestId FROM SessionReportPlayer WHERE guestId IS NOT NULL)
  `;

  // Select the appropriate statement depending on what we were asked to do.
  const stmt = (doPurge === true) ? purgeSQL : findSQL;
  const action = (doPurge === true) ? 'purge_guest' : 'find_guest';

  // Try to find all metadata item of this type.
  const guests = await ctx.env.DB.prepare(stmt).all();

  return getDBResult('dbGuestPurge', action, guests);
}


/******************************************************************************/

