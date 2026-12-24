CREATE TABLE catalog(owner TEXT PRIMARY KEY REFERENCES saves(id) ON DELETE CASCADE,data BLOB NOT NULL);
CREATE INDEX by_date ON saves(updated DESC);
CREATE INDEX by_owner ON versions(owner,id DESC);
CREATE INDEX activity_owner ON events(target);
PRAGMA user_version=2;
