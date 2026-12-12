-- Draft plan metadata is separate from text and does not count as writing activity.
CREATE TABLE chapter_plans (
  space_id TEXT NOT NULL,
  chapter_id TEXT NOT NULL,
  position INTEGER NOT NULL,
  title TEXT NOT NULL,
  objective TEXT NOT NULL,
  ideas TEXT NOT NULL,
  target_words INTEGER,
  PRIMARY KEY(space_id,chapter_id),
  UNIQUE(space_id,position),
  FOREIGN KEY(space_id,chapter_id) REFERENCES chapters(space_id,id)
);
CREATE TABLE chapter_creations (
  space_id TEXT NOT NULL REFERENCES spaces(id),
  actor_id TEXT NOT NULL,
  mutation_id TEXT NOT NULL,
  fingerprint TEXT NOT NULL,
  expected_revision INTEGER NOT NULL,
  chapter_id TEXT NOT NULL,
  title TEXT NOT NULL,
  objective TEXT NOT NULL,
  ideas TEXT NOT NULL,
  target_words INTEGER,
  committed_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  result TEXT,
  PRIMARY KEY(space_id,actor_id,mutation_id)
);
CREATE TRIGGER chapter_create BEFORE INSERT ON chapter_creations BEGIN
  SELECT CASE WHEN NOT EXISTS (SELECT 1 FROM spaces s JOIN books b ON b.space_id=s.id
    WHERE s.id=NEW.space_id AND s.owner_id=NEW.actor_id)
    THEN RAISE(ABORT,'NOT_FOUND') END;
  SELECT CASE WHEN EXISTS (SELECT 1 FROM chapter_creations WHERE space_id=NEW.space_id
    AND actor_id=NEW.actor_id AND mutation_id=NEW.mutation_id AND fingerprint<>NEW.fingerprint)
    THEN RAISE(ABORT,'MUTATION_CONFLICT') END;
  SELECT CASE WHEN EXISTS (SELECT 1 FROM chapter_creations WHERE space_id=NEW.space_id
    AND actor_id=NEW.actor_id AND mutation_id=NEW.mutation_id) THEN RAISE(IGNORE) END;
  SELECT CASE WHEN (SELECT revision FROM books WHERE space_id=NEW.space_id)<>NEW.expected_revision
    THEN RAISE(ABORT,'REVISION_CONFLICT') END;
END;
CREATE TRIGGER chapter_created AFTER INSERT ON chapter_creations BEGIN
  INSERT INTO chapters(space_id,book_id,id)
    SELECT NEW.space_id,id,NEW.chapter_id FROM books WHERE space_id=NEW.space_id;
  INSERT INTO chapter_plans VALUES(NEW.space_id,NEW.chapter_id,
    COALESCE((SELECT MAX(position) FROM chapter_plans WHERE space_id=NEW.space_id),0)+1,
    NEW.title,NEW.objective,NEW.ideas,NEW.target_words);
  UPDATE books SET revision=revision+1 WHERE space_id=NEW.space_id;
  UPDATE chapter_creations SET result=json_object('mutationId',NEW.mutation_id,
    'spaceId',NEW.space_id,'chapterId',NEW.chapter_id,'revision',0,
    'bookRevision',NEW.expected_revision+1,'committedAt',NEW.committed_at)
    WHERE space_id=NEW.space_id AND actor_id=NEW.actor_id AND mutation_id=NEW.mutation_id;
END;
