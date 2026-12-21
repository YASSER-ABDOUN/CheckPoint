CREATE TABLE projects(id TEXT PRIMARY KEY, data BLOB NOT NULL);
CREATE TABLE saves(id TEXT PRIMARY KEY, project TEXT NOT NULL REFERENCES projects ON DELETE CASCADE,
slot INTEGER NOT NULL,kind TEXT NOT NULL CHECK(kind IN ('manual','quick','auto')),created INTEGER,updated INTEGER,restored INTEGER,deleted INTEGER,details BLOB NOT NULL);
CREATE UNIQUE INDEX occupied ON saves(project,slot) WHERE deleted=0 AND kind='manual';
CREATE INDEX recent ON saves(project,kind,updated DESC);
CREATE TABLE items(owner TEXT REFERENCES saves ON DELETE CASCADE,idx INTEGER,data BLOB NOT NULL,PRIMARY KEY(owner,idx));
CREATE TABLE versions(id INTEGER PRIMARY KEY,owner TEXT REFERENCES saves ON DELETE CASCADE,data BLOB NOT NULL);
CREATE TABLE events(time INTEGER,target TEXT REFERENCES saves ON DELETE CASCADE,action TEXT);
CREATE INDEX timeline ON events(time DESC);
CREATE TABLE vault(id TEXT PRIMARY KEY,data BLOB NOT NULL);
PRAGMA user_version=1;
