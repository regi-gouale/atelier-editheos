-- Additive migration: preserve every existing event and receipt without backfilling metadata.
-- Only a mutation currently committing (result IS NULL) can supply an actor.
-- Direct maintenance writes remain unattributed rather than borrowing a prior actor.
DROP TRIGGER review_text_changed;
DROP TRIGGER review_title_changed;
DROP TRIGGER review_same_text_revision;
CREATE TRIGGER review_text_changed AFTER UPDATE OF content ON chapters WHEN OLD.content<>NEW.content BEGIN
 UPDATE chapter_reviews SET version=version+1, document=json_set(document,
 '$.state',CASE WHEN json_extract(document,'$.state')='Correction demandée' THEN 'Correction demandée' ELSE 'En cours' END,
 '$.submittedRevision',NULL,'$.validatedRevision',NULL,
 '$.history[#]',json_object('action','text_changed','actor',(SELECT actor_id FROM manuscript_mutations WHERE space_id=NEW.space_id AND chapter_id=NEW.id AND expected_revision=OLD.revision AND result IS NULL LIMIT 1),'revision',NEW.revision,'at',strftime('%Y-%m-%dT%H:%M:%fZ','now')))
 WHERE space_id=NEW.space_id AND chapter_id=NEW.id;
END;
CREATE TRIGGER review_title_changed AFTER UPDATE OF title ON chapter_plans WHEN OLD.title<>NEW.title BEGIN
 UPDATE chapter_reviews SET version=version+1, document=json_set(document,
 '$.state',CASE WHEN json_extract(document,'$.state')='Correction demandée' THEN 'Correction demandée' ELSE 'En cours' END,
 '$.submittedRevision',NULL,'$.validatedRevision',NULL,
 '$.history[#]',json_object('action','title_changed','actor',(SELECT actor_id FROM chapter_plan_mutations WHERE space_id=NEW.space_id AND chapter_id=NEW.chapter_id AND result IS NULL LIMIT 1),'revision',(SELECT revision FROM chapters WHERE space_id=NEW.space_id AND id=NEW.chapter_id),'at',strftime('%Y-%m-%dT%H:%M:%fZ','now')))
 WHERE space_id=NEW.space_id AND chapter_id=NEW.chapter_id;
END;
CREATE TRIGGER review_same_text_revision AFTER UPDATE OF revision ON chapters
WHEN OLD.revision<>NEW.revision AND OLD.content=NEW.content BEGIN
 UPDATE chapter_reviews SET version=version+1,document=json_set(document,
 '$.state',CASE WHEN json_extract(document,'$.state')='Correction demandée' THEN 'Correction demandée' ELSE 'En cours' END,
 '$.submittedRevision',NULL,'$.validatedRevision',NULL,
 '$.history[#]',json_object('action','revision_changed','actor',(SELECT actor_id FROM manuscript_mutations WHERE space_id=NEW.space_id AND chapter_id=NEW.id AND expected_revision=OLD.revision AND result IS NULL LIMIT 1),'revision',NEW.revision,'at',strftime('%Y-%m-%dT%H:%M:%fZ','now')))
 WHERE space_id=NEW.space_id AND chapter_id=NEW.id;
END;
