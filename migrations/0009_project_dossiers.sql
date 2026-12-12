-- Immutable submissions and plan confirmations. No retention/purge inferred.
CREATE TABLE project_dossiers (
 space_id TEXT PRIMARY KEY REFERENCES spaces(id),
 draft TEXT NOT NULL CHECK(json_valid(draft))
);
CREATE TABLE dossier_mutations (
 space_id TEXT NOT NULL REFERENCES spaces(id), actor_id TEXT NOT NULL, mutation_id TEXT NOT NULL,
 fingerprint TEXT NOT NULL, expected_revision INTEGER NOT NULL,
 kind TEXT NOT NULL CHECK(kind IN ('draft','submit','plan')),
 payload TEXT NOT NULL CHECK(json_valid(payload)),
 committed_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 result TEXT, PRIMARY KEY(space_id,actor_id,mutation_id)
);
CREATE TRIGGER dossier_guard BEFORE INSERT ON dossier_mutations BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM spaces WHERE id=NEW.space_id AND owner_id=NEW.actor_id)
 THEN RAISE(ABORT,'NOT_FOUND') END;
 SELECT CASE WHEN EXISTS(SELECT 1 FROM dossier_mutations WHERE space_id=NEW.space_id AND actor_id=NEW.actor_id
 AND mutation_id=NEW.mutation_id AND fingerprint<>NEW.fingerprint) THEN RAISE(ABORT,'MUTATION_CONFLICT') END;
 SELECT CASE WHEN EXISTS(SELECT 1 FROM dossier_mutations WHERE space_id=NEW.space_id AND actor_id=NEW.actor_id
 AND mutation_id=NEW.mutation_id) THEN RAISE(IGNORE) END;
 SELECT CASE WHEN (SELECT revision FROM books WHERE space_id=NEW.space_id)<>NEW.expected_revision
 THEN RAISE(ABORT,'REVISION_CONFLICT') END;
END;
CREATE TRIGGER dossier_committed AFTER INSERT ON dossier_mutations BEGIN
 INSERT INTO project_dossiers(space_id,draft) SELECT NEW.space_id,NEW.payload WHERE NEW.kind='draft'
 ON CONFLICT(space_id) DO UPDATE SET draft=excluded.draft;
 UPDATE books SET revision=revision+1 WHERE space_id=NEW.space_id;
 UPDATE dossier_mutations SET result=json_object('mutationId',NEW.mutation_id,'kind',NEW.kind,
 'bookRevision',NEW.expected_revision+1,'committedAt',NEW.committed_at,'snapshot',json(NEW.payload))
 WHERE space_id=NEW.space_id AND actor_id=NEW.actor_id AND mutation_id=NEW.mutation_id;
END;
