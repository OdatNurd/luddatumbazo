DROP TABLE IF EXISTS SessionReportPlayer;
DROP TABLE IF EXISTS SessionReportExpansions;
DROP TABLE IF EXISTS SessionReportDetails;
DROP TABLE IF EXISTS SessionReport;
DROP TABLE IF EXISTS GuestUser;
DROP TABLE IF EXISTS UserHousehold;
DROP TABLE IF EXISTS GameMetadataPlacement;
DROP TABLE IF EXISTS GameMetadata;
DROP TABLE IF EXISTS GameOwners;
DROP TABLE IF EXISTS GameExpansion;
DROP TABLE IF EXISTS GameName;
DROP TABLE IF EXISTS Game;
DROP TABLE IF EXISTS User;
DROP TABLE IF EXISTS Household;


CREATE TABLE Household (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT UNIQUE NOT NULL,
    slug TEXT UNIQUE NOT NULL
);


CREATE TABLE User (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    externalId TEXT UNIQUE NOT NULL,
    username TEXT,
    firstName TEXT NOT NULL COLLATE NOCASE,
    lastName TEXT NOT NULL COLLATE NOCASE,
    displayName TEXT NOT NULL COLLATE NOCASE,
    name GENERATED ALWAYS AS (firstName || ' ' || lastName) STORED,
    emailAddress TEXT NOT NULL,
    picture TEXT
);


CREATE TABLE UserHousehold (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    userId INTEGER NOT NULL REFERENCES User(id),
    householdId INTEGER NOT NULL REFERENCES Household(id),
    isPrimary INTEGER DEFAULT(false)
);


CREATE TABLE Game (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    bggId INTEGER DEFAULT(0),
    slug TEXT UNIQUE NOT NULL,
    description TEXT NOT NULL,
    publishedIn INTEGER NOT NULL,
    imagePath TEXT DEFAULT('')
);


CREATE TABLE GameName (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    gameId INTEGER NOT NULL REFERENCES Game(id),
    name TEXT NOT NULL COLLATE NOCASE,
    isPrimary INTEGER DEFAULT(false)
);


CREATE TABLE GameExpansion (
    id INTEGER UNIQUE PRIMARY KEY AUTOINCREMENT,
    baseGameId INTEGER REFERENCES Game(id),
    baseGameBggId INTEGER DEFAULT(0),
    expansionGameId INTEGER REFERENCES Game(id),
    expansionGameBggId INTEGER DEFAULT(0),
    entryName TEXT
);


CREATE TABLE GameOwners (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    householdId INTEGER NOT NULL REFERENCES Household(id),
    gameId INTEGER NOT NULL REFERENCES Game(id),
    gameName INTEGER NOT NULL REFERENCES GameName(id),
    gamePublisher INTEGER NOT NULL DEFAULT(0),
    storageLocationId INTEGER,
    isOnShelf INTEGER NOT NULL DEFAULT(0)
);


CREATE TABLE GameMetadata (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    metatype TEXT,
    bggId INTEGER DEFAULT(0),
    slug TEXT NOT NULL,
    name TEXT NOT NULL
);


CREATE TABLE GameMetadataPlacement (
    id INTEGER UNIQUE PRIMARY KEY AUTOINCREMENT,
    gameId INTEGER NOT NULL REFERENCES Game(id),
    metatype TEXT,
    itemId INTEGER REFERENCES GameMetadata(id)
);


CREATE TABLE GuestUser (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    firstName TEXT NOT NULL COLLATE NOCASE,
    lastName TEXT NOT NULL COLLATE NOCASE,
    displayName TEXT NOT NULL COLLATE NOCASE,
    name GENERATED ALWAYS AS (firstName || ' ' || lastName) STORED
);
CREATE UNIQUE INDEX idx_guest_name ON GuestUser(firstName, lastName);


CREATE TABLE SessionReport (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    gameId INTEGER NOT NULL REFERENCES Game(id),
    gameName INTEGER NOT NULL REFERENCES GameName(id),
    playType TEXT,
    loggingPlayerId INTEGER REFERENCES User(id),
    sessionBegin TIME NOT NULL,
    sessionEnd TIME DEFAULT(NULL),
    isLearning INTEGER DEFAULT(false),
    pausedAt TIME DEFAULT(NULL),
    pausedSeconds INTEGER NOT NULL DEFAULT 0
);


CREATE TABLE SessionReportDetails (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sessionId INTEGER NOT NULL REFERENCES SessionReport(id),
    title TEXT DEFAULT(''),
    content TEXT DEFAULT('')
);


CREATE TABLE SessionReportExpansions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sessionId INTEGER NOT NULL REFERENCES SessionReport(id),
    expansionId INTEGER NOT NULL REFERENCES Game(id),
    expansionName INTEGER NOT NULL REFERENCES GameName(id)
);
CREATE UNIQUE INDEX idx_session_expansion_unique ON SessionReportExpansions(sessionId, expansionId);
CREATE INDEX idx_session_expansion_expansion ON SessionReportExpansions(expansionId, sessionId);


CREATE TABLE SessionReportPlayer (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sessionId INTEGER NOT NULL REFERENCES SessionReport(id),
    userId INTEGER REFERENCES User(id),
    guestId INTEGER REFERENCES GuestUser(id),
    isReporter INTEGER DEFAULT(false),
    isStartingPlayer INTEGER DEFAULT(false),
    score INTEGER DEFAULT(0),
    isWinner INTEGER DEFAULT(false)
);
