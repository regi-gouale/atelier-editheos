-- Profile drafts do not consume manuscript quota or create writing activity.
CREATE TABLE project_profiles (
  space_id TEXT PRIMARY KEY REFERENCES spaces(id),
  profile TEXT NOT NULL CHECK(json_valid(profile))
);
CREATE TABLE project_profile_mutations (
  space_id TEXT NOT NULL REFERENCES spaces(id),
  actor_id TEXT NOT NULL,
  mutation_id TEXT NOT NULL,
  fingerprint TEXT NOT NULL,
  expected_revision INTEGER NOT NULL,
  profile TEXT NOT NULL,
  committed_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  result TEXT,
  PRIMARY KEY(space_id,actor_id,mutation_id)
);
CREATE TRIGGER project_profile_save BEFORE INSERT ON project_profile_mutations BEGIN
  SELECT CASE WHEN NOT EXISTS (SELECT 1 FROM spaces s JOIN books b ON b.space_id=s.id
    WHERE s.id=NEW.space_id AND s.owner_id=NEW.actor_id)
    THEN RAISE(ABORT,'NOT_FOUND') END;
  SELECT CASE WHEN EXISTS (SELECT 1 FROM project_profile_mutations WHERE space_id=NEW.space_id
    AND actor_id=NEW.actor_id AND mutation_id=NEW.mutation_id AND fingerprint<>NEW.fingerprint)
    THEN RAISE(ABORT,'MUTATION_CONFLICT') END;
  SELECT CASE WHEN EXISTS (SELECT 1 FROM project_profile_mutations WHERE space_id=NEW.space_id
    AND actor_id=NEW.actor_id AND mutation_id=NEW.mutation_id) THEN RAISE(IGNORE) END;
  SELECT CASE WHEN (SELECT revision FROM books WHERE space_id=NEW.space_id)<>NEW.expected_revision
    THEN RAISE(ABORT,'REVISION_CONFLICT') END;
END;
CREATE TRIGGER project_profile_saved AFTER INSERT ON project_profile_mutations BEGIN
  INSERT INTO project_profiles(space_id,profile) VALUES(NEW.space_id,NEW.profile)
    ON CONFLICT(space_id) DO UPDATE SET profile=excluded.profile;
  UPDATE books SET revision=revision+1 WHERE space_id=NEW.space_id;
  UPDATE project_profile_mutations SET result=json_object('mutationId',NEW.mutation_id,
    'spaceId',NEW.space_id,'profile',json(NEW.profile),'bookRevision',NEW.expected_revision+1,
    'committedAt',NEW.committed_at)
    WHERE space_id=NEW.space_id AND actor_id=NEW.actor_id AND mutation_id=NEW.mutation_id;
END;
