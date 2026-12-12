-- Title changes advance the book revision without touching chapter text or activity.
CREATE TABLE project_title_mutations (
  space_id TEXT NOT NULL REFERENCES spaces(id),
  actor_id TEXT NOT NULL,
  mutation_id TEXT NOT NULL,
  fingerprint TEXT NOT NULL,
  expected_revision INTEGER NOT NULL,
  title TEXT NOT NULL,
  committed_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  result TEXT,
  PRIMARY KEY(space_id,actor_id,mutation_id)
);
CREATE TRIGGER project_title_save BEFORE INSERT ON project_title_mutations BEGIN
  SELECT CASE WHEN NOT EXISTS (SELECT 1 FROM spaces s JOIN books b ON b.space_id=s.id
    WHERE s.id=NEW.space_id AND s.owner_id=NEW.actor_id)
    THEN RAISE(ABORT,'NOT_FOUND') END;
  SELECT CASE WHEN EXISTS (SELECT 1 FROM project_title_mutations WHERE space_id=NEW.space_id
    AND actor_id=NEW.actor_id AND mutation_id=NEW.mutation_id AND fingerprint<>NEW.fingerprint)
    THEN RAISE(ABORT,'MUTATION_CONFLICT') END;
  SELECT CASE WHEN EXISTS (SELECT 1 FROM project_title_mutations WHERE space_id=NEW.space_id
    AND actor_id=NEW.actor_id AND mutation_id=NEW.mutation_id) THEN RAISE(IGNORE) END;
  SELECT CASE WHEN (SELECT revision FROM books WHERE space_id=NEW.space_id)<>NEW.expected_revision
    THEN RAISE(ABORT,'REVISION_CONFLICT') END;
END;
CREATE TRIGGER project_title_saved AFTER INSERT ON project_title_mutations BEGIN
  UPDATE books SET title=NEW.title,revision=revision+1 WHERE space_id=NEW.space_id;
  UPDATE project_title_mutations SET result=json_object('mutationId',NEW.mutation_id,
    'spaceId',NEW.space_id,'title',NEW.title,'bookRevision',NEW.expected_revision+1,
    'committedAt',NEW.committed_at)
    WHERE space_id=NEW.space_id AND actor_id=NEW.actor_id AND mutation_id=NEW.mutation_id;
END;
