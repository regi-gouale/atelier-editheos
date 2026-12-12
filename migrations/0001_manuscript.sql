-- Internal persistence foundation. No HTTP endpoint or public authentication bypass.
PRAGMA foreign_keys = ON;
CREATE TABLE spaces (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,
  time_zone TEXT NOT NULL DEFAULT 'UTC',
  manuscript_quota INTEGER NOT NULL CHECK(manuscript_quota >= 0)
);
CREATE TABLE books (
  space_id TEXT NOT NULL REFERENCES spaces(id),
  id TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  revision INTEGER NOT NULL DEFAULT 0 CHECK(revision >= 0),
  PRIMARY KEY(space_id, id)
);
CREATE TABLE chapters (
  space_id TEXT NOT NULL,
  book_id TEXT NOT NULL,
  id TEXT NOT NULL,
  revision INTEGER NOT NULL DEFAULT 0 CHECK(revision >= 0),
  content TEXT NOT NULL DEFAULT '',
  word_count INTEGER NOT NULL DEFAULT 0 CHECK(word_count >= 0),
  PRIMARY KEY(space_id, id),
  FOREIGN KEY(space_id, book_id) REFERENCES books(space_id, id)
);
-- Receipt and command are one durable row; no automatic retention/purge policy.
CREATE TABLE manuscript_mutations (
  space_id TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  mutation_id TEXT NOT NULL,
  chapter_id TEXT NOT NULL,
  fingerprint TEXT NOT NULL,
  expected_revision INTEGER NOT NULL CHECK(expected_revision >= 0),
  content TEXT NOT NULL,
  word_count INTEGER NOT NULL CHECK(word_count >= 0),
  count_version TEXT NOT NULL CHECK(count_version = 'whitespace-v1'),
  origin TEXT NOT NULL CHECK(origin IN ('writing', 'import', 'restore')),
  committed_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  result TEXT,
  PRIMARY KEY(space_id, actor_id, mutation_id),
  FOREIGN KEY(space_id, chapter_id) REFERENCES chapters(space_id, id)
);
CREATE TABLE chapter_revisions (
  space_id TEXT NOT NULL,
  chapter_id TEXT NOT NULL,
  revision INTEGER NOT NULL,
  actor_id TEXT NOT NULL,
  mutation_id TEXT NOT NULL,
  content TEXT NOT NULL,
  word_count INTEGER NOT NULL,
  count_version TEXT NOT NULL,
  origin TEXT NOT NULL,
  committed_at TEXT NOT NULL,
  PRIMARY KEY(space_id, chapter_id, revision),
  FOREIGN KEY(space_id, actor_id, mutation_id)
    REFERENCES manuscript_mutations(space_id, actor_id, mutation_id)
);
CREATE TABLE manuscript_events (
  space_id TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  mutation_id TEXT NOT NULL,
  chapter_id TEXT NOT NULL,
  before_words INTEGER NOT NULL,
  after_words INTEGER NOT NULL,
  qualifies_activity INTEGER NOT NULL CHECK(qualifies_activity IN (0,1)),
  time_zone TEXT NOT NULL,
  committed_at TEXT NOT NULL,
  PRIMARY KEY(space_id, actor_id, mutation_id),
  FOREIGN KEY(space_id, actor_id, mutation_id)
    REFERENCES manuscript_mutations(space_id, actor_id, mutation_id)
);
CREATE TABLE manuscript_outbox (
  space_id TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  mutation_id TEXT NOT NULL,
  topic TEXT NOT NULL DEFAULT 'chapter.saved',
  delivered_at TEXT,
  PRIMARY KEY(space_id, actor_id, mutation_id),
  FOREIGN KEY(space_id, actor_id, mutation_id)
    REFERENCES manuscript_mutations(space_id, actor_id, mutation_id)
);
CREATE TRIGGER manuscript_save BEFORE INSERT ON manuscript_mutations BEGIN
  -- These guards run inside the write, including after any stale service read.
  SELECT CASE WHEN NOT EXISTS (
    SELECT 1 FROM chapters c JOIN spaces s ON s.id = c.space_id
    WHERE c.space_id = NEW.space_id AND c.id = NEW.chapter_id AND s.owner_id = NEW.actor_id
  ) THEN RAISE(ABORT, 'NOT_FOUND') END;
  SELECT CASE WHEN EXISTS (
    SELECT 1 FROM manuscript_mutations WHERE space_id = NEW.space_id
    AND actor_id = NEW.actor_id AND mutation_id = NEW.mutation_id
    AND fingerprint <> NEW.fingerprint
  ) THEN RAISE(ABORT, 'MUTATION_CONFLICT') END;
  -- Same intention is a no-op even if the chapter has advanced since its commit.
  SELECT CASE WHEN EXISTS (
    SELECT 1 FROM manuscript_mutations WHERE space_id = NEW.space_id
    AND actor_id = NEW.actor_id AND mutation_id = NEW.mutation_id
  ) THEN RAISE(IGNORE) END;
  SELECT CASE WHEN (SELECT revision FROM chapters WHERE space_id = NEW.space_id
    AND id = NEW.chapter_id) <> NEW.expected_revision
    THEN RAISE(ABORT, 'REVISION_CONFLICT') END;
  -- Quota spans the space, including every chapter; no archival loophole.
  SELECT CASE WHEN NEW.word_count + COALESCE((SELECT SUM(word_count) FROM chapters
    WHERE space_id = NEW.space_id AND id <> NEW.chapter_id),0)
    > (SELECT manuscript_quota FROM spaces WHERE id = NEW.space_id)
    THEN RAISE(ABORT, 'QUOTA_EXCEEDED') END;
END;
CREATE TRIGGER manuscript_saved AFTER INSERT ON manuscript_mutations BEGIN
  INSERT INTO manuscript_events
    SELECT NEW.space_id, NEW.actor_id, NEW.mutation_id, NEW.chapter_id,
      c.word_count, NEW.word_count,
      CASE WHEN NEW.origin = 'writing' AND c.content <> NEW.content THEN 1 ELSE 0 END,
      s.time_zone, NEW.committed_at
    FROM chapters c JOIN spaces s ON s.id = c.space_id
    WHERE c.space_id = NEW.space_id AND c.id = NEW.chapter_id;
  UPDATE chapters SET content = NEW.content, word_count = NEW.word_count, revision = revision + 1
    WHERE space_id = NEW.space_id AND id = NEW.chapter_id;
  UPDATE books SET revision = revision + 1 WHERE space_id = NEW.space_id AND id =
    (SELECT book_id FROM chapters WHERE space_id = NEW.space_id AND id = NEW.chapter_id);
  INSERT INTO chapter_revisions VALUES(NEW.space_id, NEW.chapter_id, NEW.expected_revision + 1,
    NEW.actor_id, NEW.mutation_id, NEW.content, NEW.word_count, NEW.count_version, NEW.origin, NEW.committed_at);
  INSERT INTO manuscript_outbox(space_id, actor_id, mutation_id)
    VALUES(NEW.space_id, NEW.actor_id, NEW.mutation_id);
  UPDATE manuscript_mutations SET result = json_object(
    'status','committed', 'mutationId', NEW.mutation_id, 'chapterId', NEW.chapter_id,
    'revision', NEW.expected_revision + 1,
    'bookRevision', (SELECT b.revision FROM books b JOIN chapters c
      ON b.space_id = c.space_id AND b.id = c.book_id WHERE c.space_id = NEW.space_id AND c.id = NEW.chapter_id),
    'wordCount',NEW.word_count, 'countVersion',NEW.count_version, 'committedAt',NEW.committed_at)
    WHERE space_id = NEW.space_id AND actor_id = NEW.actor_id AND mutation_id = NEW.mutation_id;
END;
