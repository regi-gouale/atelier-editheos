-- Complement the existing model; never install IGG-41's alternative 0009 schema.
-- A revision increment, even with identical text, makes submission and anchors stale.
CREATE TRIGGER review_same_text_revision AFTER UPDATE OF revision ON chapters
WHEN OLD.revision<>NEW.revision AND OLD.content=NEW.content BEGIN
 UPDATE chapter_reviews SET version=version+1,document=json_set(document,
 '$.state',CASE WHEN json_extract(document,'$.state')='Correction demandée' THEN 'Correction demandée' ELSE 'En cours' END,
 '$.submittedRevision',NULL,'$.validatedRevision',NULL,
 '$.history[#]',json_object('action','revision_changed','revision',NEW.revision,'at',strftime('%Y-%m-%dT%H:%M:%fZ','now')))
 WHERE space_id=NEW.space_id AND chapter_id=NEW.id;
END;
-- Chapter title changes do not increment the text revision in the existing plan API.
-- Therefore explicitly clear anchor verification, independently of trigger ordering.
CREATE TRIGGER review_title_anchors AFTER UPDATE OF title ON chapter_plans
WHEN OLD.title<>NEW.title BEGIN
 UPDATE chapter_reviews SET document=json_set(document,'$.threads',json(
 (SELECT json_group_array(json_set(value,'$.anchorVerifiedRevision',NULL)) FROM json_each(document,'$.threads'))))
 WHERE space_id=NEW.space_id AND chapter_id=NEW.chapter_id;
END;
