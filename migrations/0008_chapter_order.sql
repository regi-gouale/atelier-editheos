-- Complete permutations only; ranks, book revision and receipt commit together.
CREATE TABLE chapter_order_mutations (
  space_id TEXT NOT NULL REFERENCES spaces(id),
  actor_id TEXT NOT NULL,
  mutation_id TEXT NOT NULL,
  fingerprint TEXT NOT NULL,
  expected_revision INTEGER NOT NULL,
  chapter_ids TEXT NOT NULL,
  committed_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  result TEXT,
  PRIMARY KEY(space_id,actor_id,mutation_id)
);
CREATE TRIGGER chapter_order_check BEFORE INSERT ON chapter_order_mutations BEGIN
  SELECT CASE WHEN NOT EXISTS (SELECT 1 FROM spaces s JOIN books b ON b.space_id=s.id
    WHERE s.id=NEW.space_id AND s.owner_id=NEW.actor_id) THEN RAISE(ABORT,'NOT_FOUND') END;
  SELECT CASE WHEN EXISTS (SELECT 1 FROM chapter_order_mutations WHERE space_id=NEW.space_id
    AND actor_id=NEW.actor_id AND mutation_id=NEW.mutation_id AND fingerprint<>NEW.fingerprint)
    THEN RAISE(ABORT,'MUTATION_CONFLICT') END;
  SELECT CASE WHEN EXISTS (SELECT 1 FROM chapter_order_mutations WHERE space_id=NEW.space_id
    AND actor_id=NEW.actor_id AND mutation_id=NEW.mutation_id) THEN RAISE(IGNORE) END;
  SELECT CASE WHEN (SELECT revision FROM books WHERE space_id=NEW.space_id)<>NEW.expected_revision
    THEN RAISE(ABORT,'REVISION_CONFLICT') END;
  SELECT CASE WHEN json_array_length(NEW.chapter_ids)<>(SELECT COUNT(*) FROM chapter_plans WHERE space_id=NEW.space_id)
    OR (SELECT COUNT(DISTINCT value) FROM json_each(NEW.chapter_ids))<>json_array_length(NEW.chapter_ids)
    OR EXISTS (SELECT 1 FROM json_each(NEW.chapter_ids) j WHERE NOT EXISTS
      (SELECT 1 FROM chapter_plans p WHERE p.space_id=NEW.space_id AND p.chapter_id=j.value))
    THEN RAISE(ABORT,'INVALID_ORDER') END;
END;
CREATE TRIGGER chapter_order_apply AFTER INSERT ON chapter_order_mutations BEGIN
  -- Move through a disjoint negative range to respect the immediate UNIQUE constraint.
  UPDATE chapter_plans SET position=-position WHERE space_id=NEW.space_id;
  UPDATE chapter_plans SET position=(SELECT CAST(j.key AS INTEGER)+1 FROM json_each(NEW.chapter_ids) j
    WHERE j.value=chapter_plans.chapter_id) WHERE space_id=NEW.space_id;
  UPDATE books SET revision=revision+1 WHERE space_id=NEW.space_id;
  UPDATE chapter_order_mutations SET result=json_object('mutationId',NEW.mutation_id,
    'spaceId',NEW.space_id,'chapterIds',json(NEW.chapter_ids),
    'bookRevision',NEW.expected_revision+1,'committedAt',NEW.committed_at)
    WHERE space_id=NEW.space_id AND actor_id=NEW.actor_id AND mutation_id=NEW.mutation_id;
END;
