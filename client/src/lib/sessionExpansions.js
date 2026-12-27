/******************************************************************************/


/* Expansion picker helpers for the session report dialog.
 *
 * The game expansions API returns the expansion records listed for a game:
 * local games carry an id, while BoardGameGeek-only entries have a null id
 * and a name. The picker turns those records into options with a local game
 * id, a display name and an owned flag; records with no local game keep a
 * null id so the picker can show them disabled. */


/******************************************************************************/


/* Whether an expansion option can be chosen. An option with no local game id
 * is listed for the game but is not in the database yet, so it is disabled. */
export function isExpansionPickable(option) {
  return option.id !== null && option.id !== undefined;
}


/******************************************************************************/


/* The local game ids of the pickable options in an option list, as strings. */
export function pickableExpansionIds(options) {
  return options
    .filter(option => isExpansionPickable(option))
    .map(option => String(option.id));
}


/******************************************************************************/


/* Build expansion picker options from the expansion records listed for the
 * main game. Local games owned by the user's households are marked owned so
 * the picker can list them first; the main game itself is never an option.
 *
 * records:   the expansionGames entries from the game expansions API
 *            ({ id, bggId, name }).
 * games:     the full game list ({ id, bggId, name, owned }).
 * excludeId: the main game id, which cannot also be an expansion.
 * selected:  current selections to keep visible even when the records omit
 *            them, so an edit does not hide a saved expansion.
 *
 * Returns [{ id, name, owned }] with id as a string, or null when unavailable.
 * A record with a BGG id that matches a local game resolves to that game. */
export function buildExpansionOptions(records, games, options = {}) {
  const { excludeId = null, selected = [] } = options;
  const baseId = (excludeId === null || excludeId === undefined)
    ? null
    : String(excludeId);
  const seen = [];
  const result = [];

  const add = record => {
    let local = null;

    if (record.id !== null && record.id !== undefined) {
      local = games.find(game => String(game.id) === String(record.id)) ?? null;
    }
    else if (Number(record.bggId) > 0) {
      local = games.find(game => Number(game.bggId) === Number(record.bggId)) ?? null;
    }

    const id = local === null ? null : String(local.id);
    if (id !== null && id === baseId) {
      return;
    }

    const name = local?.name ?? record.name ?? 'Unknown expansion';
    const key = id !== null
      ? `id:${id}`
      : `bgg:${record.bggId ?? 0}:${name}`;
    if (seen.includes(key) === true) {
      return;
    }
    seen.push(key);

    result.push({
      id,
      name,
      owned: local?.owned === true
    });
  };

  (records ?? []).forEach(add);

  for (const selectedId of (selected ?? [])) {
    const local = games.find(game => String(game.id) === String(selectedId));
    if (local !== undefined) {
      add({ id: local.id, bggId: local.bggId, name: local.name });
    }
  }

  return result;
}


/******************************************************************************/
