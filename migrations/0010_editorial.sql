-- Assignments are provisioned by an authorized operator, never by browser self-grant.
CREATE TABLE editorial_assignments (
 space_id TEXT NOT NULL REFERENCES spaces(id), editor_id TEXT NOT NULL,
 can_decide INTEGER NOT NULL DEFAULT 0 CHECK(can_decide IN (0,1)),
 PRIMARY KEY(space_id,editor_id)
);
CREATE TABLE chapter_reviews (
 space_id TEXT NOT NULL, chapter_id TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 0,
 document TEXT NOT NULL CHECK(json_valid(document)), PRIMARY KEY(space_id,chapter_id),
 FOREIGN KEY(space_id,chapter_id) REFERENCES chapters(space_id,id)
);
CREATE TABLE editorial_mutations (
 space_id TEXT NOT NULL, chapter_id TEXT NOT NULL, actor_id TEXT NOT NULL, mutation_id TEXT NOT NULL,
 fingerprint TEXT NOT NULL, expected_revision INTEGER NOT NULL, expected_version INTEGER NOT NULL,
 required_role TEXT NOT NULL CHECK(required_role IN ('author','editor')),
 document TEXT NOT NULL CHECK(json_valid(document)),
 committed_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 result TEXT, PRIMARY KEY(space_id,actor_id,mutation_id),
 FOREIGN KEY(space_id,chapter_id) REFERENCES chapters(space_id,id)
);
CREATE TRIGGER editorial_guard BEFORE INSERT ON editorial_mutations BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM chapters c JOIN spaces s ON s.id=c.space_id WHERE c.space_id=NEW.space_id AND c.id=NEW.chapter_id
 AND ((NEW.required_role='author' AND s.owner_id=NEW.actor_id) OR (NEW.required_role='editor' AND EXISTS(SELECT 1 FROM editorial_assignments a WHERE a.space_id=s.id AND a.editor_id=NEW.actor_id AND a.can_decide=1)))) THEN RAISE(ABORT,'NOT_FOUND') END;
 SELECT CASE WHEN EXISTS(SELECT 1 FROM editorial_mutations WHERE space_id=NEW.space_id AND actor_id=NEW.actor_id AND mutation_id=NEW.mutation_id AND fingerprint<>NEW.fingerprint) THEN RAISE(ABORT,'MUTATION_CONFLICT') END;
 SELECT CASE WHEN EXISTS(SELECT 1 FROM editorial_mutations WHERE space_id=NEW.space_id AND actor_id=NEW.actor_id AND mutation_id=NEW.mutation_id) THEN RAISE(IGNORE) END;
 SELECT CASE WHEN (SELECT revision FROM chapters WHERE space_id=NEW.space_id AND id=NEW.chapter_id)<>NEW.expected_revision OR COALESCE((SELECT version FROM chapter_reviews WHERE space_id=NEW.space_id AND chapter_id=NEW.chapter_id),0)<>NEW.expected_version THEN RAISE(ABORT,'REVISION_CONFLICT') END;
END;
CREATE TRIGGER editorial_committed AFTER INSERT ON editorial_mutations BEGIN
 INSERT INTO chapter_reviews(space_id,chapter_id,version,document) VALUES(NEW.space_id,NEW.chapter_id,NEW.expected_version+1,NEW.document)
 ON CONFLICT(space_id,chapter_id) DO UPDATE SET version=excluded.version,document=excluded.document;
 UPDATE editorial_mutations SET result=json_object('mutationId',NEW.mutation_id,'revision',NEW.expected_revision,'version',NEW.expected_version+1,'committedAt',NEW.committed_at)
 WHERE space_id=NEW.space_id AND actor_id=NEW.actor_id AND mutation_id=NEW.mutation_id;
END;
-- Any actual text change invalidates submission/validation, including future import/restore paths.
-- Titles are editorial changes too. Threads retain their old anchor revision until explicit review.
CREATE TRIGGER review_text_changed AFTER UPDATE OF content ON chapters WHEN OLD.content<>NEW.content BEGIN
 UPDATE chapter_reviews SET version=version+1, document=json_set(document,
 '$.state',CASE WHEN json_extract(document,'$.state')='Correction demandée' THEN 'Correction demandée' ELSE 'En cours' END,
 '$.submittedRevision',NULL,'$.validatedRevision',NULL,
 '$.history[#]',json_object('action','text_changed','actor',(SELECT actor_id FROM manuscript_mutations WHERE space_id=NEW.space_id AND chapter_id=NEW.id AND expected_revision=OLD.revision ORDER BY committed_at DESC LIMIT 1),'revision',NEW.revision,'at',strftime('%Y-%m-%dT%H:%M:%fZ','now')))
 WHERE space_id=NEW.space_id AND chapter_id=NEW.id;
END;
CREATE TRIGGER review_title_changed AFTER UPDATE OF title ON chapter_plans WHEN OLD.title<>NEW.title BEGIN
 UPDATE chapter_reviews SET version=version+1, document=json_set(document,
 '$.state',CASE WHEN json_extract(document,'$.state')='Correction demandée' THEN 'Correction demandée' ELSE 'En cours' END,
 '$.submittedRevision',NULL,'$.validatedRevision',NULL,
 '$.history[#]',json_object('action','title_changed','actor',(SELECT actor_id FROM chapter_plan_mutations WHERE space_id=NEW.space_id AND chapter_id=NEW.chapter_id ORDER BY committed_at DESC LIMIT 1),'at',strftime('%Y-%m-%dT%H:%M:%fZ','now')))
 WHERE space_id=NEW.space_id AND chapter_id=NEW.chapter_id;
END;
CREATE TRIGGER review_initialize AFTER INSERT ON chapters BEGIN
 INSERT INTO chapter_reviews(space_id,chapter_id,document) VALUES(NEW.space_id,NEW.id,
 json_object('state',CASE WHEN NEW.content='' THEN 'À écrire' ELSE 'En cours' END,'submittedRevision',NULL,'validatedRevision',NULL,'threads',json('[]'),'history',json('[]')));
END;
INSERT INTO chapter_reviews(space_id,chapter_id,document)
 SELECT space_id,id,json_object('state',CASE WHEN content='' THEN 'À écrire' ELSE 'En cours' END,'submittedRevision',NULL,'validatedRevision',NULL,'threads',json('[]'),'history',json('[]')) FROM chapters
 WHERE NOT EXISTS(SELECT 1 FROM chapter_reviews r WHERE r.space_id=chapters.space_id AND r.chapter_id=chapters.id);
