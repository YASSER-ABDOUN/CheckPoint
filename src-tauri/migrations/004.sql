-- Capture chronology is structural, like saves.created. Pins stay encrypted.
CREATE TABLE capture_order (
    owner TEXT PRIMARY KEY REFERENCES saves(id) ON DELETE CASCADE,
    captured INTEGER NOT NULL
);
INSERT INTO capture_order(owner,captured)
SELECT s.id, coalesce((SELECT max(time) FROM events
    WHERE target=s.id AND action='Overwrite'),s.created,s.updated,0)
FROM saves s;
CREATE INDEX capture_date ON capture_order(captured DESC);
PRAGMA user_version=4;
