-- Plan changes preserve text, quota and writing activity. Book revision protects the plan.
CREATE TABLE chapter_plan_mutations (
  space_id TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  mutation_id TEXT NOT NULL,
  chapter_id TEXT NOT NULL,
  fingerprint TEXT NOT NULL,
  expected_revision INTEGER NOT NULL,
  title TEXT NOT NULL,
  objective TEXT NOT NULL,
  ideas TEXT NOT NULL,
  target_words INTEGER,
  committed_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  result TEXT,
  PRIMARY KEY(space_id,actor_id,mutation_id),
  FOREIGN KEY(space_id,chapter_id) REFERENCES chapter_plans(space_id,chapter_id)
);
CREATE TRIGGER chapter_plan_update BEFORE INSERT ON chapter_plan_mutations BEGIN
  SELECT CASE WHEN NOT EXISTS (SELECT 1 FROM chapter_plans p JOIN spaces s ON s.id=p.space_id
    WHERE p.space_id=NEW.space_id AND p.chapter_id=NEW.chapter_id AND s.owner_id=NEW.actor_id)
    THEN RAISE(ABORT,'NOT_FOUND') END;
  SELECT CASE WHEN EXISTS (SELECT 1 FROM chapter_plan_mutations WHERE space_id=NEW.space_id
    AND actor_id=NEW.actor_id AND mutation_id=NEW.mutation_id AND fingerprint<>NEW.fingerprint)
    THEN RAISE(ABORT,'MUTATION_CONFLICT') END;
  SELECT CASE WHEN EXISTS (SELECT 1 FROM chapter_plan_mutations WHERE space_id=NEW.space_id
    AND actor_id=NEW.actor_id AND mutation_id=NEW.mutation_id) THEN RAISE(IGNORE) END;
  SELECT CASE WHEN (SELECT revision FROM books WHERE space_id=NEW.space_id)<>NEW.expected_revision
    THEN RAISE(ABORT,'REVISION_CONFLICT') END;
END;
CREATE TRIGGER chapter_plan_updated AFTER INSERT ON chapter_plan_mutations BEGIN
  UPDATE chapter_plans SET title=NEW.title,objective=NEW.objective,ideas=NEW.ideas,target_words=NEW.target_words
    WHERE space_id=NEW.space_id AND chapter_id=NEW.chapter_id;
  UPDATE books SET revision=revision+1 WHERE space_id=NEW.space_id;
  UPDATE chapter_plan_mutations SET result=json_object('mutationId',NEW.mutation_id,
    'spaceId',NEW.space_id,'chapterId',NEW.chapter_id,'title',NEW.title,'objective',NEW.objective,
    'ideas',json(NEW.ideas),'targetWords',NEW.target_words,
    'bookRevision',NEW.expected_revision+1,'committedAt',NEW.committed_at)
    WHERE space_id=NEW.space_id AND actor_id=NEW.actor_id AND mutation_id=NEW.mutation_id;
END;
