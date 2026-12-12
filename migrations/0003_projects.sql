-- Creation receipt and resources commit together. No commercial entitlement is granted.
CREATE TABLE project_creations (
  actor_id TEXT NOT NULL REFERENCES user(id),
  mutation_id TEXT NOT NULL,
  fingerprint TEXT NOT NULL,
  space_id TEXT NOT NULL UNIQUE,
  book_id TEXT NOT NULL,
  title TEXT NOT NULL,
  time_zone TEXT NOT NULL,
  manuscript_quota INTEGER NOT NULL CHECK(manuscript_quota >= 0),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY(actor_id, mutation_id)
);
CREATE TRIGGER project_create BEFORE INSERT ON project_creations BEGIN
  SELECT CASE WHEN EXISTS (SELECT 1 FROM project_creations
    WHERE actor_id=NEW.actor_id AND mutation_id=NEW.mutation_id AND fingerprint<>NEW.fingerprint)
    THEN RAISE(ABORT, 'MUTATION_CONFLICT') END;
  SELECT CASE WHEN EXISTS (SELECT 1 FROM project_creations
    WHERE actor_id=NEW.actor_id AND mutation_id=NEW.mutation_id)
    THEN RAISE(IGNORE) END;
END;
CREATE TRIGGER project_created AFTER INSERT ON project_creations BEGIN
  INSERT INTO spaces(id,owner_id,time_zone,manuscript_quota)
    VALUES(NEW.space_id,NEW.actor_id,NEW.time_zone,NEW.manuscript_quota);
  INSERT INTO books(space_id,id,title) VALUES(NEW.space_id,NEW.book_id,NEW.title);
END;
