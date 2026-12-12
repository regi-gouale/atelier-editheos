-- F05–F08: server-only assignments; no public assignment or purge endpoint.
CREATE TABLE editorial_assignments (
  space_id TEXT NOT NULL REFERENCES spaces(id), editor_id TEXT NOT NULL REFERENCES user(id),
  active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
  PRIMARY KEY(space_id,editor_id)
);
CREATE TABLE editorial_chapters (
  space_id TEXT NOT NULL, chapter_id TEXT NOT NULL, document TEXT NOT NULL CHECK(json_valid(document)),
  PRIMARY KEY(space_id,chapter_id), FOREIGN KEY(space_id,chapter_id) REFERENCES chapters(space_id,id)
);
INSERT INTO editorial_chapters SELECT space_id,id,json_set('{"status":"À écrire","stateVersion":0,"reviewVersion":0,"submittedRevision":null,"validation":null,"threads":[]}','$.status',CASE WHEN length(trim(content))>0 THEN 'En cours' ELSE 'À écrire' END) FROM chapters;
CREATE TRIGGER editorial_initialize AFTER INSERT ON chapters BEGIN
  INSERT INTO editorial_chapters VALUES(NEW.space_id,NEW.id,'{"status":"À écrire","stateVersion":0,"reviewVersion":0,"submittedRevision":null,"validation":null,"threads":[]}');
END;
CREATE TABLE editorial_mutations (
 space_id TEXT NOT NULL, chapter_id TEXT NOT NULL, actor_id TEXT NOT NULL, mutation_id TEXT NOT NULL,
 role TEXT NOT NULL CHECK(role IN ('author','editor')), fingerprint TEXT NOT NULL,
 expected_revision INTEGER NOT NULL, expected_state INTEGER NOT NULL, expected_review INTEGER NOT NULL,
 document TEXT NOT NULL CHECK(json_valid(document)), result TEXT,
 committed_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 PRIMARY KEY(space_id,actor_id,mutation_id),
 FOREIGN KEY(space_id,chapter_id) REFERENCES chapters(space_id,id)
);
CREATE TABLE editorial_history (
 id INTEGER PRIMARY KEY, space_id TEXT NOT NULL, chapter_id TEXT NOT NULL,
 actor_id TEXT NOT NULL, revision INTEGER NOT NULL, action TEXT NOT NULL, detail TEXT NOT NULL,
 document TEXT NOT NULL, committed_at TEXT NOT NULL
);
CREATE INDEX editorial_history_chapter ON editorial_history(space_id,chapter_id,id);
CREATE TABLE editorial_outbox (
 history_id INTEGER PRIMARY KEY REFERENCES editorial_history(id), topic TEXT NOT NULL DEFAULT 'editorial.changed', delivered_at TEXT
);
CREATE TRIGGER editorial_audited AFTER INSERT ON editorial_history BEGIN
 INSERT INTO editorial_outbox(history_id) VALUES(NEW.id);
END;
CREATE TRIGGER editorial_guard BEFORE INSERT ON editorial_mutations BEGIN
 SELECT CASE WHEN NOT EXISTS (SELECT 1 FROM chapters c JOIN spaces s ON s.id=c.space_id
   WHERE c.space_id=NEW.space_id AND c.id=NEW.chapter_id AND
   ((NEW.role='author' AND s.owner_id=NEW.actor_id) OR
    (NEW.role='editor' AND s.owner_id<>NEW.actor_id AND EXISTS(SELECT 1 FROM editorial_assignments a
      WHERE a.space_id=s.id AND a.editor_id=NEW.actor_id AND a.active=1)))) THEN RAISE(ABORT,'NOT_FOUND') END;
 SELECT CASE WHEN EXISTS(SELECT 1 FROM editorial_mutations WHERE space_id=NEW.space_id AND actor_id=NEW.actor_id
   AND mutation_id=NEW.mutation_id AND fingerprint<>NEW.fingerprint) THEN RAISE(ABORT,'MUTATION_CONFLICT') END;
 SELECT CASE WHEN EXISTS(SELECT 1 FROM editorial_mutations WHERE space_id=NEW.space_id AND actor_id=NEW.actor_id
   AND mutation_id=NEW.mutation_id) THEN RAISE(IGNORE) END;
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM chapters c JOIN editorial_chapters e ON e.space_id=c.space_id AND e.chapter_id=c.id
   WHERE c.space_id=NEW.space_id AND c.id=NEW.chapter_id AND c.revision=NEW.expected_revision
   AND json_extract(e.document,'$.stateVersion')=NEW.expected_state
   AND json_extract(e.document,'$.reviewVersion')=NEW.expected_review) THEN RAISE(ABORT,'REVISION_CONFLICT') END;
END;
CREATE TRIGGER editorial_committed AFTER INSERT ON editorial_mutations BEGIN
 UPDATE editorial_chapters SET document=NEW.document WHERE space_id=NEW.space_id AND chapter_id=NEW.chapter_id;
 INSERT INTO editorial_history(space_id,chapter_id,actor_id,revision,action,detail,document,committed_at)
 VALUES(NEW.space_id,NEW.chapter_id,NEW.actor_id,NEW.expected_revision,
   json_extract(NEW.fingerprint,'$.command.action'),NEW.fingerprint,NEW.document,NEW.committed_at);
 UPDATE editorial_mutations SET result=json_object('mutationId',NEW.mutation_id,'revision',NEW.expected_revision,
   'editorial',json(NEW.document),'committedAt',NEW.committed_at)
   WHERE space_id=NEW.space_id AND actor_id=NEW.actor_id AND mutation_id=NEW.mutation_id;
END;
-- Last successful login is session creation, not polling and never writing activity.
CREATE TABLE editorial_logins (user_id TEXT PRIMARY KEY, connected_at TEXT NOT NULL);
INSERT INTO editorial_logins SELECT userId,MAX(createdAt) FROM session GROUP BY userId;
CREATE TRIGGER editorial_login AFTER INSERT ON session BEGIN
 INSERT INTO editorial_logins(user_id,connected_at) VALUES(NEW.userId,NEW.createdAt)
 ON CONFLICT(user_id) DO UPDATE SET connected_at=excluded.connected_at;
END;

CREATE TRIGGER editorial_text_changed AFTER UPDATE ON chapters WHEN OLD.content<>NEW.content BEGIN
 UPDATE editorial_chapters SET document=json_set(document,
 '$.status',CASE WHEN json_extract(document,'$.status')='Correction demandée' THEN 'Correction demandée' ELSE 'En cours' END,
 '$.stateVersion',json_extract(document,'$.stateVersion')+1,
 '$.reviewVersion',json_extract(document,'$.reviewVersion')+1,
 '$.submittedRevision',NULL,
 '$.validation',CASE WHEN json_type(document,'$.validation')='object' THEN json_set(json_extract(document,'$.validation'),'$.obsolete',json('true')) ELSE NULL END,
 '$.threads',json(COALESCE((SELECT json_group_array(json_set(value,'$.anchor.state','pending','$.version',json_extract(value,'$.version')+1)) FROM json_each(document,'$.threads')),'[]')))
 WHERE space_id=NEW.space_id AND chapter_id=NEW.id;
 INSERT INTO editorial_history(space_id,chapter_id,actor_id,revision,action,detail,document,committed_at)
 SELECT NEW.space_id,NEW.id,COALESCE((SELECT actor_id FROM manuscript_mutations WHERE space_id=NEW.space_id AND chapter_id=NEW.id AND expected_revision=OLD.revision ORDER BY rowid DESC LIMIT 1),(SELECT owner_id FROM spaces WHERE id=NEW.space_id)),NEW.revision,'text-changed','Modification du texte enregistrée',document,strftime('%Y-%m-%dT%H:%M:%fZ','now')
 FROM editorial_chapters WHERE space_id=NEW.space_id AND chapter_id=NEW.id;
END;

CREATE TRIGGER editorial_title_changed AFTER UPDATE ON chapter_plans WHEN OLD.title<>NEW.title BEGIN
 UPDATE editorial_chapters SET document=json_set(document,
 '$.status',CASE WHEN json_extract(document,'$.status')='Correction demandée' THEN 'Correction demandée' ELSE 'En cours' END,
 '$.stateVersion',json_extract(document,'$.stateVersion')+1,
 '$.reviewVersion',json_extract(document,'$.reviewVersion')+1,
 '$.submittedRevision',NULL,
 '$.validation',CASE WHEN json_type(document,'$.validation')='object' THEN json_set(json_extract(document,'$.validation'),'$.obsolete',json('true')) ELSE NULL END,
 '$.threads',json(COALESCE((SELECT json_group_array(json_set(value,'$.anchor.state','pending','$.version',json_extract(value,'$.version')+1)) FROM json_each(document,'$.threads')),'[]')))
 WHERE space_id=NEW.space_id AND chapter_id=NEW.chapter_id;
 INSERT INTO editorial_history(space_id,chapter_id,actor_id,revision,action,detail,document,committed_at)
 SELECT NEW.space_id,NEW.chapter_id,(SELECT owner_id FROM spaces WHERE id=NEW.space_id),(SELECT revision FROM chapters WHERE space_id=NEW.space_id AND id=NEW.chapter_id),'title-changed','Modification du titre de chapitre enregistrée',document,strftime('%Y-%m-%dT%H:%M:%fZ','now')
 FROM editorial_chapters WHERE space_id=NEW.space_id AND chapter_id=NEW.chapter_id;
END;

CREATE TRIGGER editorial_same_text_revision AFTER UPDATE ON chapters WHEN OLD.content=NEW.content AND OLD.revision<>NEW.revision BEGIN
 UPDATE editorial_chapters SET document=json_set(document,
 '$.stateVersion',json_extract(document,'$.stateVersion')+1,
 '$.reviewVersion',json_extract(document,'$.reviewVersion')+1,
 '$.status',CASE WHEN json_extract(document,'$.status') IN ('Validé','Prêt pour publication','À analyser par l’éditeur','Corrigé') THEN 'En cours' ELSE json_extract(document,'$.status') END,
 '$.submittedRevision',NULL,
 '$.validation',CASE WHEN json_type(document,'$.validation')='object' THEN json_set(json_extract(document,'$.validation'),'$.obsolete',json('true')) ELSE NULL END,
 '$.threads',json(COALESCE((SELECT json_group_array(json_set(value,'$.anchor.state','pending','$.version',json_extract(value,'$.version')+1)) FROM json_each(document,'$.threads')),'[]')))
 WHERE space_id=NEW.space_id AND chapter_id=NEW.id;
 INSERT INTO editorial_history(space_id,chapter_id,actor_id,revision,action,detail,document,committed_at)
 SELECT NEW.space_id,NEW.id,(SELECT owner_id FROM spaces WHERE id=NEW.space_id),NEW.revision,'revision-changed','Nouvelle révision enregistrée sans différence textuelle',document,strftime('%Y-%m-%dT%H:%M:%fZ','now')
 FROM editorial_chapters WHERE space_id=NEW.space_id AND chapter_id=NEW.id;
END;
