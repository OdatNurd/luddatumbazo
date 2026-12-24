import { Collection, $check, $ } from "@axel669/aegis";
import { execSQLFiles } from "@odatnurd/d1-query/aegis";
import { HttpError } from "@odatnurd/cf-requests";

import {
  dbSessionDetails, dbSessionInsert, dbSessionList, dbSessionPause, dbSessionResume,
  dbSessionStatus, dbSessionUpdate
} from '#db/session';


/******************************************************************************/


/* The status counts are a small, security-adjacent summary: household history
 * is personalization, but the wrong player join would make the menu shortcut
 * appear for the wrong people. These checks use a real local D1 database so
 * the joins and distinct-session behavior are exercised together. */
export default Collection`Session Status, List Filters, and Pause`({
  "dbSessionStatus": async ({ runScope: ctx }) => {
    // Load only the tables these counts exercise. The full bootstrap schema
    // contains multi-line triggers that the lightweight test SQL splitter does
    // not preserve, and none of them affect this query.
    await execSQLFiles(ctx.env.DB, 'test/db/setup.sql');

    await ctx.env.DB.batch([
      // Users 1 and 2 share household 10; user 1 also belongs to household 11
      // with user 3. User 4 is in a household the current user does not share.
      ctx.env.DB.prepare(`
        INSERT INTO Household (id, name, slug)
             VALUES (10, 'Shared', 'shared'),
                    (11, 'Second', 'second'),
                    (12, 'Other', 'other')
      `),
      ctx.env.DB.prepare(`
        INSERT INTO User
          (id, externalId, firstName, lastName, displayName, emailAddress)
             VALUES (1, 'user-1', 'One', 'User', 'User One', 'one@example.com'),
                    (2, 'user-2', 'Two', 'User', 'User Two', 'two@example.com'),
                    (3, 'user-3', 'Three', 'User', 'User Three', 'three@example.com'),
                    (4, 'user-4', 'Four', 'User', 'User Four', 'four@example.com')
      `),
      ctx.env.DB.prepare(`
        INSERT INTO UserHousehold (userId, householdId, isPrimary)
             VALUES (1, 10, 1),
                    (1, 11, 0),
                    (2, 10, 1),
                    (3, 11, 1),
                    (4, 12, 1)
      `),
      ctx.env.DB.prepare(`
        INSERT INTO Game (id, slug, description, publishedIn)
             VALUES (100, 'test-game', 'A game for session status tests', 2026)
      `),
      ctx.env.DB.prepare(`
        INSERT INTO GameName (id, gameId, name, isPrimary)
             VALUES (100, 100, 'Test Game', 1)
      `),
      ctx.env.DB.prepare(`
        INSERT INTO GuestUser (id, firstName, lastName, displayName)
             VALUES (50, 'Guest', 'Player', 'Guest Player')
      `),
      ctx.env.DB.prepare(`
        INSERT INTO SessionReport
          (id, gameId, gameName, playType, loggingPlayerId, sessionBegin, sessionEnd)
             VALUES (101, 100, 100, 'cardboard', 1, '2026-01-01T10:00:00Z', '2026-01-01T11:00:00Z'),
                    (102, 100, 100, 'cardboard', 2, '2026-01-02T10:00:00Z', NULL),
                    (103, 100, 100, 'cardboard', 2, '2026-01-03T10:00:00Z', '2026-01-03T11:00:00Z'),
                    (104, 100, 100, 'cardboard', 1, '2026-01-04T10:00:00Z', NULL),
                    (105, 100, 100, 'cardboard', 3, '2026-01-05T10:00:00Z', NULL),
                    (106, 100, 100, 'cardboard', 4, '2026-01-06T10:00:00Z', '2026-01-06T11:00:00Z'),
                    (107, 100, 100, 'cardboard', 1, '2026-01-07T10:00:00Z', NULL),
                    (108, 100, 100, 'cardboard', 2, '2026-01-08T10:00:00Z', '2026-01-08T11:00:00Z'),
                    (109, 100, 100, 'steam', 1, '2026-01-09T10:00:00Z', NULL)
      `),
      ctx.env.DB.prepare(`
        UPDATE SessionReport SET isLearning = 1 WHERE id = 109
      `),
      ctx.env.DB.prepare(`
        INSERT INTO SessionReportDetails (sessionId, title, content)
             VALUES (101, 'Session 101', ''),
                    (102, 'Session 102', ''),
                    (103, 'Session 103', ''),
                    (104, 'Session 104', ''),
                    (105, 'Session 105', ''),
                    (106, 'Session 106', ''),
                    (107, 'Session 107', ''),
                    (108, 'Session 108', ''),
                    (109, 'Session 109', '')
      `),
      ctx.env.DB.prepare(`
        INSERT INTO SessionReportPlayer
          (id, sessionId, userId, guestId, isReporter)
             VALUES (1001, 101, 1, NULL, 1),
                    (1002, 101, NULL, 50, 0),
                    (1003, 102, 2, NULL, 1),
                    (1004, 103, NULL, 50, 1),
                    (1005, 104, NULL, 50, 0),
                    (1006, 105, 3, NULL, 1),
                    (1007, 106, 4, NULL, 1),
                    (1008, 107, 1, NULL, 1),
                    (1009, 107, 2, NULL, 0),
                    (1010, 108, 2, NULL, 1),
                    (1011, 109, 1, NULL, 1),
                    (1012, 109, NULL, 50, 0)
      `)
    ]);

    await $check`should count all reports and only null-ended reports as open`
      .value(await dbSessionStatus(ctx, 1))
      .isObject()
      .eq($.total, 9)
      .eq($.open, 5);

    await $check`should count distinct reports with a player in any shared household`
      .value(await dbSessionStatus(ctx, 1))
      .isObject()
      .eq($.householdSessions, 6)
      .eq($.householdOpen, 4);

    await $check`should return zero household counts for a user with no memberships`
      .value(await dbSessionStatus(ctx, 999))
      .isObject()
      .eq($.total, 9)
      .eq($.open, 5)
      .eq($.householdSessions, 0)
      .eq($.householdOpen, 0);

    const open = await dbSessionList(ctx, { status: 'open' });
    const closed = await dbSessionList(ctx, { status: 'closed' });
    const complete = await dbSessionList(ctx);
    const seven = open.find(row => row.id === 107);
    const ids = rows => rows.map(row => row.id);
    const players = (...keys) => ({ keys });

    await $check`should filter the list to open reports and mark them open`
      .value(open)
      .isArray($)
      .eq($.length, 5)
      .eq($[0].isOpen, true);

    await $check`should filter the list to closed reports`
      .value(closed)
      .isArray($)
      .eq($.length, 4)
      .eq($[0].isOpen, false);

    await $check`should return the complete list when status is omitted`
      .value(complete)
      .isArray($)
      .eq($.length, 9);

    await $check`should attach the batched player summary to each list row`
      .value(seven)
      .isObject()
      .eq($.players.length, 2)
      .eq($.players[0].key, 'u:1')
      .eq($.players[1].key, 'u:2');

    await $check`should mark household sessions from every shared household`
      .value(ids(await dbSessionList(ctx, {
        userId: 1,
        household: 'me',
        reverse: true
      })))
      .isArray($)
      .eq($.length, 6)
      .eq($[0], 109)
      .eq($[1], 107)
      .eq($[2], 105)
      .eq($[3], 102)
      .eq($[4], 108)
      .eq($[5], 101);

    await $check`should exclude guest-only and other-household sessions from the me filter`
      .value(ids(await dbSessionList(ctx, { userId: 1, household: 'me', reverse: true })))
      .isArray($)
      .eq($.length, 6)
      .eq($[0], 109)
      .eq($[5], 101);

    await $check`should match any selected user when match is any`
      .value(ids(await dbSessionList(ctx, {
        userId: 1,
        players: players('u:1', 'u:2'),
        match: 'any'
      })))
      .isArray($)
      .eq($.length, 5)
      .includes($, 101)
      .includes($, 102)
      .includes($, 107)
      .includes($, 108)
      .includes($, 109);

    await $check`should require every selected user by default`
      .value(ids(await dbSessionList(ctx, {
        userId: 1,
        players: players('u:1', 'u:2')
      })))
      .isArray($)
      .eq($.length, 1)
      .eq($[0], 107);

    await $check`should mix users and guests when match is any`
      .value(ids(await dbSessionList(ctx, {
        userId: 1,
        players: players('u:3', 'g:50'),
        match: 'any'
      })))
      .isArray($)
      .eq($.length, 5)
      .includes($, 101)
      .includes($, 103)
      .includes($, 104)
      .includes($, 105)
      .includes($, 109);

    await $check`should return no rows when all match cannot be satisfied`
      .value(await dbSessionList(ctx, {
        userId: 1,
        players: players('u:3', 'g:50'),
        match: 'all'
      }))
      .isArray($)
      .eq($.length, 0);

    await $check`should collapse duplicate player keys`
      .value(ids(await dbSessionList(ctx, {
        userId: 1,
        players: players('u:1', 'u:1')
      })))
      .isArray($)
      .eq($.length, 3)
      .includes($, 101)
      .includes($, 107)
      .includes($, 109);

    await $check`should return the complete list when no players are selected`
      .value(ids(await dbSessionList(ctx, {
        userId: 1,
        players: players()
      })))
      .isArray($)
      .eq($.length, 9);

    await $check`should compose status with a player filter`
      .value(ids(await dbSessionList(ctx, {
        userId: 1,
        status: 'open',
        players: players('u:1')
      })))
      .isArray($)
      .eq($.length, 2)
      .includes($, 107)
      .includes($, 109);

    await $check`should compose a date range with the other filters`
      .value(ids(await dbSessionList(ctx, {
        userId: 1,
        from: '2026-01-02T00:00:00.000Z',
        to: '2026-01-04T23:59:59.999Z'
      })))
      .isArray($)
      .eq($.length, 3)
      .includes($, 102)
      .includes($, 103)
      .includes($, 104);

    await $check`should filter by play type and learning flag`
      .value(ids(await dbSessionList(ctx, {
        userId: 1,
        playType: 'steam',
        learning: true
      })))
      .isArray($)
      .eq($.length, 1)
      .eq($[0], 109);

    await $check`should return isHousehold as a real boolean`
      .value(await dbSessionList(ctx, { userId: 1, status: 'open' }))
      .isArray($)
      .eq($.find(row => row.id === 109).isHousehold, true)
      .eq($.find(row => row.id === 104).isHousehold, false);

    await $check`should group household and open rows before date order`
      .value(ids(await dbSessionList(ctx, { userId: 1, reverse: true })))
      .isArray($)
      .eq($.length, 9)
      .eq($[0], 109)
      .eq($[1], 107)
      .eq($[2], 105)
      .eq($[3], 102)
      .eq($[4], 108)
      .eq($[5], 101)
      .eq($[6], 104)
      .eq($[7], 106)
      .eq($[8], 103);

    await $check`should reverse only the date direction within each group`
      .value(ids(await dbSessionList(ctx, { userId: 1 })))
      .isArray($)
      .eq($[0], 102)
      .eq($[1], 105)
      .eq($[2], 107)
      .eq($[3], 109)
      .eq($[4], 101)
      .eq($[5], 108);

    await $check`should keep game-scoped session lists chronological`
      .value(ids(await dbSessionList(ctx, {
        userId: 1,
        gameIds: [100],
        reverse: true
      })))
      .isArray($)
      .eq($.length, 9)
      .eq($[0], 109)
      .eq($[1], 108)
      .eq($[8], 101);

    await $check`should compose a game filter with player and status filters`
      .value(ids(await dbSessionList(ctx, {
        userId: 1,
        gameIds: [100],
        status: 'open',
        players: { keys: ['u:1'] }
      })))
      .isArray($)
      .eq($.length, 2)
      .eq($[0], 107)
      .eq($[1], 109);

    await $check`should mark the same number of household rows as the status count`
      .value((await dbSessionList(ctx, { userId: 1 }))
        .filter(row => row.isHousehold === true).length)
      .eq($, 6);

    await $check`should expose a searchable roster string with the players`
      .value((await dbSessionList(ctx, { userId: 1 }))
        .find(row => row.id === 107)
        .playerNames)
      .eq($, 'User One, User Two');
  },


  /****************************************************************************/


  "pause lifecycle": async ({ runScope: ctx }) => {
    await execSQLFiles(ctx.env.DB, 'test/db/setup.sql');

    await ctx.env.DB.batch([
      ctx.env.DB.prepare(`
        INSERT INTO User
          (id, externalId, firstName, lastName, displayName, emailAddress)
             VALUES (1, 'user-1', 'One', 'User', 'User One', 'one@example.com')
      `),
      ctx.env.DB.prepare(`
        INSERT INTO Game (id, slug, description, publishedIn)
             VALUES (100, 'test-game', 'A game for session pause tests', 2026)
      `),
      ctx.env.DB.prepare(`
        INSERT INTO GameName (id, gameId, name, isPrimary)
             VALUES (100, 100, 'Test Game', 1)
      `),
      ctx.env.DB.prepare(`
        INSERT INTO SessionReport
          (id, gameId, gameName, playType, loggingPlayerId, sessionBegin, sessionEnd)
             VALUES (101, 100, 100, 'cardboard', 1, '2026-01-01T10:00:00.000Z', NULL),
                    (102, 100, 100, 'cardboard', 1, '2026-01-01T10:00:00.000Z', '2026-01-01T11:00:00.000Z')
      `),
      ctx.env.DB.prepare(`
        INSERT INTO SessionReportDetails (sessionId, title, content)
             VALUES (101, 'Open report', ''),
                    (102, 'Closed report', '')
      `),
      ctx.env.DB.prepare(`
        INSERT INTO SessionReportPlayer (sessionId, userId, guestId, isReporter)
             VALUES (101, 1, NULL, 1),
                    (102, 1, NULL, 1)
      `)
    ]);

    const initial = await dbSessionDetails(ctx, 101, 1);
    await $check`should expose default pause fields on details`
      .value(initial)
      .isObject()
      .eq($.isOpen, true)
      .eq($.isPaused, false)
      .eq($.pausedAt, null)
      .eq($.pausedSeconds, 0);

    const paused = await dbSessionPause(ctx, 101, 1);
    await $check`should store a server pause time on an open session`
      .value(paused)
      .isObject()
      .eq($.isPaused, true)
      .eq($.pausedSeconds, 0);

    await $check`should set a pause start timestamp`
      .value(paused.pausedAt !== null)
      .eq($, true);

    const pausedAgain = await dbSessionPause(ctx, 101, 1);
    await $check`should keep the original pause time when paused twice`
      .value(pausedAgain.pausedAt)
      .eq($, paused.pausedAt);

    const resumed = await dbSessionResume(ctx, 101, 1);
    await $check`should clear the active pause on resume`
      .value(resumed)
      .isObject()
      .eq($.isPaused, false)
      .eq($.pausedAt, null);

    const resumedAgain = await dbSessionResume(ctx, 101, 1);
    await $check`should not count the same pause twice when resumed twice`
      .value(resumedAgain.pausedSeconds)
      .eq($, resumed.pausedSeconds);

    // Use a fixed pause start to check finalizing an active pause on close.
    await ctx.env.DB.prepare(`
      UPDATE SessionReport
         SET pausedAt = '2026-01-01T10:20:00.000Z', pausedSeconds = 60
       WHERE id = 101
    `).run();

    const closed = await dbSessionUpdate(ctx, 101, {
      sessionEnd: '2026-01-01T10:50:00.000Z'
    }, 1);
    await $check`should finalize the active pause at the chosen end time when closing`
      .value(closed)
      .isObject()
      .eq($.isOpen, false)
      .eq($.isPaused, false)
      .eq($.pausedAt, null)
      .eq($.pausedSeconds, 1860);

    const reopened = await dbSessionUpdate(ctx, 101, { sessionEnd: null }, 1);
    await $check`should clear pause state but keep break total when reopening`
      .value(reopened)
      .isObject()
      .eq($.isOpen, true)
      .eq($.isPaused, false)
      .eq($.pausedAt, null)
      .eq($.pausedSeconds, 1860);

    await ctx.env.DB.prepare(`
      UPDATE SessionReport SET pausedAt = '2026-01-01T10:20:00.000Z' WHERE id = 101
    `).run();

    const edited = await dbSessionUpdate(ctx, 101, { title: 'Still open' }, 1);
    await $check`should keep an active pause during an ordinary edit`
      .value(edited)
      .isObject()
      .eq($.title, 'Still open')
      .eq($.isPaused, true)
      .eq($.pausedAt, '2026-01-01T10:20:00.000Z')
      .eq($.pausedSeconds, 1860);

    // The edit dialog always sends the blank end field as sessionEnd: null for
    // an open report; saving it must not clear the active pause.
    const editedBlankEnd = await dbSessionUpdate(ctx, 101, {
      sessionEnd: null,
      title: 'Still open with blank end'
    }, 1);
    await $check`should keep an active pause when an open edit sends a blank end`
      .value(editedBlankEnd)
      .isObject()
      .eq($.title, 'Still open with blank end')
      .eq($.isOpen, true)
      .eq($.isPaused, true)
      .eq($.pausedAt, '2026-01-01T10:20:00.000Z')
      .eq($.pausedSeconds, 1860);

    await ctx.env.DB.prepare(`
      UPDATE SessionReport
         SET pausedAt = '2026-01-01T10:20:00.000Z', pausedSeconds = 7
       WHERE id = 101
    `).run();

    const early = await dbSessionUpdate(ctx, 101, {
      sessionEnd: '2026-01-01T10:10:00.000Z'
    }, 1);
    await $check`should add zero pause seconds when closing before the pause started`
      .value(early)
      .isObject()
      .eq($.isOpen, false)
      .eq($.pausedAt, null)
      .eq($.pausedSeconds, 7);

    const closedPause = await dbSessionPause(ctx, 101, 1);
    const closedResume = await dbSessionResume(ctx, 101, 1);
    await $check`should leave a closed session unchanged on pause`
      .value(closedPause)
      .isObject()
      .eq($.isPaused, false)
      .eq($.pausedAt, null)
      .eq($.pausedSeconds, 7);

    await $check`should leave a closed session unchanged on resume`
      .value(closedResume)
      .isObject()
      .eq($.isPaused, false)
      .eq($.pausedAt, null)
      .eq($.pausedSeconds, 7);

    await dbSessionUpdate(ctx, 101, { sessionEnd: null }, 1);
    await ctx.env.DB.prepare(`
      UPDATE SessionReport SET pausedAt = '2026-01-01T10:30:00.000Z' WHERE id = 101
    `).run();

    const list = await dbSessionList(ctx, { userId: 1, status: 'open' });
    await $check`should expose pause state on open session list rows`
      .value(list.find(row => row.id === 101))
      .isObject()
      .eq($.isPaused, true)
      .eq($.pausedAt, '2026-01-01T10:30:00.000Z')
      .eq($.pausedSeconds, 7);
  },


  /****************************************************************************/


  "roster editing": async ({ runScope: ctx }) => {
    await execSQLFiles(ctx.env.DB, 'test/db/setup.sql');

    await ctx.env.DB.batch([
      ctx.env.DB.prepare(`
        INSERT INTO User
          (id, externalId, firstName, lastName, displayName, emailAddress)
             VALUES (1, 'user-1', 'One', 'User', 'User One', 'one@example.com'),
                    (2, 'user-2', 'Two', 'User', 'User Two', 'two@example.com'),
                    (3, 'user-3', 'Three', 'User', 'User Three', 'three@example.com')
      `),
      ctx.env.DB.prepare(`
        INSERT INTO Game (id, slug, description, publishedIn)
             VALUES (100, 'test-game', 'A game for roster tests', 2026)
      `),
      ctx.env.DB.prepare(`
        INSERT INTO GameName (id, gameId, name, isPrimary)
             VALUES (100, 100, 'Test Game', 1)
      `),
      ctx.env.DB.prepare(`
        INSERT INTO GuestUser (id, firstName, lastName, displayName)
             VALUES (50, 'Guest', 'Player', 'Guest Player'),
                    (51, 'Marisue', 'Martin', 'Marisue M.'),
                    (52, 'Donna', 'Martin', 'Donna M.')
      `),
      ctx.env.DB.prepare(`
        INSERT INTO SessionReport
          (id, gameId, gameName, playType, loggingPlayerId, sessionBegin, sessionEnd)
             VALUES (101, 100, 100, 'cardboard', 1, '2026-01-01T10:00:00.000Z', NULL),
                    (102, 100, 100, 'cardboard', 2, '2026-01-02T10:00:00.000Z', '2026-01-02T11:00:00.000Z'),
                    (103, 100, 100, 'cardboard', 2, '2026-01-03T10:00:00.000Z', NULL),
                    (104, 100, 100, 'cardboard', 2, '2026-01-04T10:00:00.000Z', NULL),
                    (105, 100, 100, 'cardboard', 2, '2026-01-05T10:00:00.000Z', NULL)
      `),
      ctx.env.DB.prepare(`
        INSERT INTO SessionReportDetails (sessionId, title, content)
             VALUES (101, 'Open roster', ''),
                    (102, 'Closed roster', ''),
                    (103, 'Self removal', ''),
                    (104, 'Reporter joins later', ''),
                    (105, 'Remove reporter', '')
      `),
      ctx.env.DB.prepare(`
        INSERT INTO SessionReportPlayer
          (id, sessionId, userId, guestId, isReporter, isStartingPlayer, score, isWinner)
             VALUES (1001, 101, 1, NULL, 1, 1, 10, 1),
                    (1002, 101, NULL, 50, 0, 0, 5, 0),
                    (1003, 102, 2, NULL, 1, 0, 3, 0),
                    (1004, 103, 2, NULL, 1, 0, 0, 0),
                    (1005, 103, 1, NULL, 0, 0, 0, 0),
                    (1006, 104, NULL, 50, 0, 0, 0, 0),
                    (1007, 105, 2, NULL, 1, 0, 0, 0),
                    (1008, 105, 1, NULL, 0, 0, 0, 0)
      `)
    ]);

    // Reuse the current results of a player row when keeping it in a roster.
    const keep = player => ({
      playerId: player.playerId,
      score: player.score,
      isWinner: player.isWinner,
      isStartingPlayer: player.isStartingPlayer
    });

    const guestCount = async () => {
      const lookup = await ctx.env.DB.prepare(`SELECT COUNT(*) AS count FROM GuestUser`).all();
      return lookup.results[0].count;
    };

    // 1. Add a user while open; the kept rows keep their ids and results.
    const added = await dbSessionUpdate(ctx, 101, {
      roster: [
        { playerId: 1001, score: 10, isWinner: true, isStartingPlayer: true },
        { playerId: 1002, score: 5, isWinner: false, isStartingPlayer: false },
        { userId: 3, score: 7, isWinner: false, isStartingPlayer: false }
      ]
    }, 1);

    await $check`should add a user and keep the existing player rows`
      .value(added.players)
      .isArray($)
      .eq($.length, 3)
      .eq($.find(player => player.playerId === 1001).score, 10)
      .eq($.find(player => player.playerId === 1001).isWinner, true)
      .eq($.find(player => player.playerId === 1002).score, 5);

    await $check`should mark an added user as a non-reporter with the submitted results`
      .value(added.players.find(player => player.isUser === true && player.userId === 3))
      .isObject()
      .eq($.name, 'User Three')
      .eq($.isReporter, false)
      .eq($.score, 7)
      .eq($.isStartingPlayer, false);

    // 2. Add a new guest: a GuestUser row is created and the player row points
    // at its id.
    const beforeDana = await dbSessionDetails(ctx, 101, 1);
    const guestsBeforeDana = await guestCount();
    const withDana = await dbSessionUpdate(ctx, 101, {
      roster: [
        ...beforeDana.players.map(keep),
        { firstName: 'Dana', lastName: 'Scully', score: 12, isWinner: false, isStartingPlayer: false }
      ]
    }, 1);
    const danaRow = await ctx.env.DB.prepare(`
      SELECT id, displayName FROM GuestUser WHERE name = 'Dana Scully'
    `).all();
    const danaId = danaRow.results[0]?.id;

    await $check`should create one guest record for a new guest name`
      .value(await guestCount())
      .eq($, guestsBeforeDana + 1);

    await $check`should add the new guest player with the submitted results`
      .value(withDana.players.find(player => player.isUser === false && player.userId === danaId))
      .isObject()
      .eq($.name, 'Dana S.')
      .eq($.isReporter, false)
      .eq($.score, 12);

    await $check`should keep the existing players when adding a new guest`
      .value(withDana.players.length)
      .eq($, beforeDana.players.length + 1);

    // 3. Add an existing guest name: the existing GuestUser row is reused.
    const beforeMarisue = await dbSessionDetails(ctx, 101, 1);
    const guestsBeforeMarisue = await guestCount();
    const withMarisue = await dbSessionUpdate(ctx, 101, {
      roster: [
        ...beforeMarisue.players.map(keep),
        { firstName: 'Marisue', lastName: 'Martin', score: 3, isWinner: false, isStartingPlayer: false }
      ]
    }, 1);

    await $check`should not create a guest record for an existing guest name`
      .value(await guestCount())
      .eq($, guestsBeforeMarisue);

    await $check`should reuse the existing guest id for an existing guest name`
      .value(withMarisue.players.find(player => player.isUser === false && player.userId === 51))
      .isObject()
      .eq($.name, 'Marisue M.')
      .eq($.score, 3);

    // 4. Remove a player: their row is deleted and the other rows stay intact.
    const beforeRemove = await dbSessionDetails(ctx, 101, 1);
    const keptIds = beforeRemove.players
      .filter(player => player.playerId !== 1002)
      .map(player => player.playerId);
    const removed = await dbSessionUpdate(ctx, 101, {
      roster: beforeRemove.players.filter(player => player.playerId !== 1002).map(keep)
    }, 1);

    await $check`should delete a player missing from the roster`
      .value(removed.players.some(player => player.playerId === 1002))
      .eq($, false);

    await $check`should keep the other player rows and ids when removing a player`
      .value(removed.players.map(player => player.playerId).sort((a, b) => a - b).join(','))
      .eq($, keptIds.slice().sort((a, b) => a - b).join(','));

    const removedRow = await ctx.env.DB.prepare(`
      SELECT COUNT(*) AS count FROM SessionReportPlayer WHERE sessionId = 101 AND id = 1002
    `).all();
    await $check`should remove the deleted player row from the database`
      .value(removedRow.results[0].count)
      .eq($, 0);

    // 5. The reporter added later is marked as the reporter; removing the
    // reporter keeps ownership on the session.
    const reporterAdded = await dbSessionUpdate(ctx, 104, {
      roster: [
        { playerId: 1006, score: 0, isWinner: false, isStartingPlayer: false },
        { userId: 2, score: 4, isWinner: true, isStartingPlayer: false }
      ]
    }, 2);
    const addedReporter = reporterAdded.players.find(player =>
      player.isUser === true && player.userId === 2);

    await $check`should mark the reporter as reporter when added to the roster`
      .value(addedReporter)
      .isObject()
      .eq($.isReporter, true)
      .eq($.score, 4)
      .eq($.isWinner, true);

    const reporterRow = await ctx.env.DB.prepare(`
      SELECT isReporter FROM SessionReportPlayer
       WHERE sessionId = 104 AND userId = 2
    `).all();
    await $check`should store the reporter flag on the added reporter row`
      .value(reporterRow.results[0]?.isReporter)
      .eq($, 1);

    const reporterRemoved = await dbSessionUpdate(ctx, 104, {
      roster: [{ playerId: 1006, score: 0, isWinner: false, isStartingPlayer: false }]
    }, 2);

    await $check`should keep ownership when the reporter is removed from the roster`
      .value(reporterRemoved)
      .isObject()
      .eq($.loggingPlayerId, 2)
      .eq($.reporterName, 'User Two')
      .eq($.canEdit, true)
      .eq($.players.length, 1);

    // 6a. A non-reporter player may remove the reporter; the reporter keeps
    // ownership and the actor keeps edit access while still a player.
    const removedReporter = await dbSessionUpdate(ctx, 105, {
      roster: [{ playerId: 1008, score: 0, isWinner: false, isStartingPlayer: false }]
    }, 1);

    await $check`should let a non-reporter player remove the reporter from the roster`
      .value(removedReporter)
      .isObject()
      .eq($.loggingPlayerId, 2)
      .eq($.reporterName, 'User Two')
      .eq($.canEdit, true)
      .eq($.players.length, 1)
      .eq($.players[0].userId, 1);

    // 6b. A non-reporter user player removes themselves; they lose edit access.
    const selfRemoved = await dbSessionUpdate(ctx, 103, {
      roster: [{ playerId: 1004, score: 0, isWinner: false, isStartingPlayer: false }]
    }, 1);

    await $check`should return canEdit false when a non-reporter removes themselves`
      .value(selfRemoved)
      .isObject()
      .eq($.canEdit, false)
      .eq($.loggingPlayerId, 2)
      .eq($.players.length, 1)
      .eq($.players[0].userId, 2);

    // Adding an existing guest name in different case reuses that guest instead
    // of creating a second row (the name columns are case-insensitive).
    const beforeCase = await dbSessionDetails(ctx, 105, 1);
    const guestsBeforeCase = await guestCount();
    const withCaseGuest = await dbSessionUpdate(ctx, 105, {
      roster: [
        ...beforeCase.players.map(keep),
        { firstName: 'donna', lastName: 'martin', score: 2, isWinner: false, isStartingPlayer: false }
      ]
    }, 1);

    await $check`should reuse an existing guest matched in different case`
      .value(await guestCount())
      .eq($, guestsBeforeCase);

    await $check`should add the case-variant guest with the existing guest id`
      .value(withCaseGuest.players.find(player => player.isUser === false && player.userId === 52))
      .isObject()
      .eq($.name, 'Donna M.')
      .eq($.score, 2);

    // A guest name with an apostrophe is stored as data, not SQL.
    const beforeApostrophe = await dbSessionDetails(ctx, 105, 1);
    const guestsBeforeApostrophe = await guestCount();
    const withApostrophe = await dbSessionUpdate(ctx, 105, {
      roster: [
        ...beforeApostrophe.players.map(keep),
        { firstName: "O'Brien", lastName: 'Smith', score: 1, isWinner: false, isStartingPlayer: false }
      ]
    }, 1);
    const apostropheGuest = await ctx.env.DB.prepare(`
      SELECT id FROM GuestUser WHERE firstName = ?1 AND lastName = ?2
    `).bind("O'Brien", 'Smith').all();
    const apostropheId = apostropheGuest.results[0]?.id;

    await $check`should create a guest whose name has an apostrophe`
      .value(await guestCount())
      .eq($, guestsBeforeApostrophe + 1);

    await $check`should add a player row for the apostrophe guest`
      .value(withApostrophe.players.find(player => player.isUser === false && player.userId === apostropheId))
      .isObject()
      .eq($.name, "O'Brien S.")
      .eq($.score, 1);

    // 7. Roster rule failures return 400 via HttpError.
    await $check`should reject an empty roster`
      .call(dbSessionUpdate, ctx, 101, { roster: [] }, 1)
      .throws($, 'roster must contain at least one player', HttpError);

    await $check`should reject a duplicate player row id in a roster`
      .call(dbSessionUpdate, ctx, 101, {
        roster: [{ playerId: 1001 }, { playerId: 1001 }]
      }, 1)
      .throws($, 'duplicate roster player 1001', HttpError);

    await $check`should reject a duplicate user id in a roster`
      .call(dbSessionUpdate, ctx, 101, {
        roster: [{ userId: 2 }, { userId: 2 }]
      }, 1)
      .throws($, 'duplicate roster user 2', HttpError);

    await $check`should reject a guest name repeated in different case`
      .call(dbSessionUpdate, ctx, 105, {
        roster: [
          { firstName: 'Dana', lastName: 'Scully' },
          { firstName: 'dana', lastName: 'scully' }
        ]
      }, 1)
      .throws($, 'duplicate roster guest Dana S.', HttpError);

    await $check`should reject a guest already kept on the roster`
      .call(dbSessionUpdate, ctx, 104, {
        roster: [
          { playerId: 1006 },
          { firstName: 'Guest', lastName: 'Player' }
        ]
      }, 2)
      .throws($, 'duplicate roster guest Guest Player', HttpError);

    await $check`should reject an unknown player row id`
      .call(dbSessionUpdate, ctx, 101, {
        roster: [{ playerId: 9999 }]
      }, 1)
      .throws($, 'session has no player 9999', HttpError);

    await $check`should reject an unknown user id`
      .call(dbSessionUpdate, ctx, 101, {
        roster: [{ userId: 999 }]
      }, 1)
      .throws($, 'invalid player user: no such user 999', HttpError);

    await $check`should reject a user id already kept as a player row`
      .call(dbSessionUpdate, ctx, 101, {
        roster: [{ playerId: 1001 }, { userId: 1 }]
      }, 1)
      .throws($, 'user 1 is already on the roster', HttpError);

    await $check`should reject a roster entry with no identity`
      .call(dbSessionUpdate, ctx, 101, { roster: [{ score: 5 }] }, 1)
      .throws($, 'each roster entry needs exactly one of playerId, userId, or a guest name', HttpError);

    await $check`should reject a roster entry with more than one identity`
      .call(dbSessionUpdate, ctx, 101, {
        roster: [{ playerId: 1001, userId: 2 }]
      }, 1)
      .throws($, 'each roster entry needs exactly one of playerId, userId, or a guest name', HttpError);

    await $check`should reject a guest entry without a last name`
      .call(dbSessionUpdate, ctx, 101, { roster: [{ firstName: 'Dana' }] }, 1)
      .throws($, 'guest entries need firstName and lastName', HttpError);

    await $check`should reject players and roster together`
      .call(dbSessionUpdate, ctx, 101, {
        players: [{ playerId: 1001, score: 1 }],
        roster: [{ playerId: 1001 }]
      }, 1)
      .throws($, 'players and roster cannot be combined in one update', HttpError);

    // 8a. The reporter may change the roster on a closed report without
    // reopening it; the report stays closed and its end time is unchanged.
    const closedRoster = await dbSessionUpdate(ctx, 102, {
      roster: [
        { playerId: 1003, score: 3, isWinner: false, isStartingPlayer: false },
        { userId: 1, score: 6, isWinner: false, isStartingPlayer: false }
      ]
    }, 2);

    await $check`should allow the reporter to add a player to a closed report`
      .value(closedRoster)
      .isObject()
      .eq($.isOpen, false)
      .eq($.sessionEnd, '2026-01-02T11:00:00.000Z')
      .eq($.loggingPlayerId, 2)
      .eq($.canEdit, true)
      .eq($.players.length, 2)
      .eq($.players.find(player => player.isUser === true && player.userId === 1).score, 6)
      .eq($.players.find(player => player.userId === 1).isReporter, false);

    const closedRemoved = await dbSessionUpdate(ctx, 102, {
      roster: [{ playerId: 1003, score: 3, isWinner: false, isStartingPlayer: false }]
    }, 2);

    await $check`should allow the reporter to remove a player from a closed report`
      .value(closedRemoved)
      .isObject()
      .eq($.isOpen, false)
      .eq($.players.length, 1)
      .eq($.players[0].playerId, 1003);

    // 8b. Reopening and changing the roster in the same request is still
    // allowed.
    const reopened = await dbSessionUpdate(ctx, 102, {
      sessionEnd: null,
      roster: [
        { playerId: 1003, score: 3, isWinner: false, isStartingPlayer: false },
        { userId: 1, score: 6, isWinner: false, isStartingPlayer: false }
      ]
    }, 2);

    await $check`should allow reopening and changing the roster in one request`
      .value(reopened)
      .isObject()
      .eq($.isOpen, true)
      .eq($.loggingPlayerId, 2)
      .eq($.canEdit, true)
      .eq($.players.length, 2)
      .eq($.players.find(player => player.isUser === true && player.userId === 1).score, 6)
      .eq($.players.find(player => player.userId === 1).isReporter, false);

    // Closing an open report may also change the roster in the same request.
    const closing = await dbSessionDetails(ctx, 102, 2);
    const closedWithRoster = await dbSessionUpdate(ctx, 102, {
      sessionEnd: '2026-01-02T11:30:00.000Z',
      roster: closing.players.map(player => player.playerId === 1003
        ? { ...keep(player), score: 8 }
        : keep(player))
    }, 2);

    await $check`should allow changing the roster while closing an open report`
      .value(closedWithRoster)
      .isObject()
      .eq($.isOpen, false)
      .eq($.sessionEnd, '2026-01-02T11:30:00.000Z')
      .eq($.players.length, 2)
      .eq($.players.find(player => player.playerId === 1003).score, 8);

    // 9. The legacy partial players update still works and only touches the
    // rows it names. It also works on a closed report.
    const beforeLegacy = await dbSessionDetails(ctx, 101, 1);
    const legacy = await dbSessionUpdate(ctx, 101, {
      players: [{ playerId: 1001, score: 55 }]
    }, 1);

    await $check`should update only the named player with the legacy players field`
      .value(legacy.players.find(player => player.playerId === 1001))
      .isObject()
      .eq($.score, 55)
      .eq($.isWinner, true)
      .eq($.isStartingPlayer, true);

    await $check`should leave the other roster rows unchanged on a legacy update`
      .value(legacy.players.filter(player => player.playerId !== 1001))
      .isArray($)
      .eq($.length, beforeLegacy.players.length - 1);

    const closedLegacy = await dbSessionUpdate(ctx, 102, {
      players: [{ playerId: 1003, score: 9 }]
    }, 2);

    await $check`should allow a legacy players update on a closed report`
      .value(closedLegacy)
      .isObject()
      .eq($.isOpen, false)
      .eq($.players.find(player => player.playerId === 1003).score, 9);

    // 10. Creating a report with a guest name that matches an existing guest in
    // a different case reuses that guest instead of failing to resolve it.
    const guestsBeforeAdd = await guestCount();
    const addedWithCaseGuest = await dbSessionInsert(ctx, {
      gameId: 100,
      expansions: [],
      playType: 'cardboard',
      sessionBegin: '2026-01-06T10:00:00.000Z',
      sessionEnd: null,
      isLearning: false,
      title: '',
      content: '',
      loggingPlayerId: 1,
      players: {
        users: [{ userId: 1, isStartingPlayer: false, score: 0, isWinner: false }],
        guests: [{ firstName: 'donna', lastName: 'martin', isStartingPlayer: false, score: 2, isWinner: false }]
      }
    });

    await $check`should reuse a case-variant guest when adding a report`
      .value(await guestCount())
      .eq($, guestsBeforeAdd);

    await $check`should add the case-variant guest to the new report`
      .value(addedWithCaseGuest.players.find(player => player.isUser === false && player.userId === 52))
      .isObject()
      .eq($.name, 'Donna M.')
      .eq($.score, 2);
  },
});


/******************************************************************************/
