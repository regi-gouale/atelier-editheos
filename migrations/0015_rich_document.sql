-- Additive: old content and historical revisions remain untouched.
ALTER TABLE chapters ADD COLUMN rich_document TEXT;
ALTER TABLE manuscript_mutations ADD COLUMN rich_document TEXT;
ALTER TABLE chapter_revisions ADD COLUMN rich_document TEXT;
-- Prevent an old client from silently discarding formatting. Old receipt retries remain valid.
CREATE TRIGGER manuscript_plain_client BEFORE INSERT ON manuscript_mutations
WHEN NEW.rich_document IS NULL AND EXISTS(SELECT 1 FROM chapters c JOIN spaces s ON s.id=c.space_id WHERE c.space_id=NEW.space_id AND c.id=NEW.chapter_id AND s.owner_id=NEW.actor_id AND c.rich_document IS NOT NULL)
AND NOT EXISTS(SELECT 1 FROM manuscript_mutations WHERE space_id=NEW.space_id AND actor_id=NEW.actor_id AND mutation_id=NEW.mutation_id)
BEGIN
 SELECT RAISE(ABORT,'RICH_DOCUMENT_REQUIRED');
END;
DROP TRIGGER manuscript_saved;
CREATE TRIGGER manuscript_saved AFTER INSERT ON manuscript_mutations BEGIN
  INSERT INTO manuscript_events
    SELECT NEW.space_id, NEW.actor_id, NEW.mutation_id, NEW.chapter_id,
      c.word_count, NEW.word_count,
      CASE WHEN NEW.origin = 'writing' AND c.content <> NEW.content THEN 1 ELSE 0 END,
      s.time_zone, NEW.committed_at
    FROM chapters c JOIN spaces s ON s.id = c.space_id
    WHERE c.space_id = NEW.space_id AND c.id = NEW.chapter_id;
  UPDATE chapters SET content = NEW.content, rich_document = NEW.rich_document, word_count = NEW.word_count, revision = revision + 1
    WHERE space_id = NEW.space_id AND id = NEW.chapter_id;
  UPDATE books SET revision = revision + 1 WHERE space_id = NEW.space_id AND id =
    (SELECT book_id FROM chapters WHERE space_id = NEW.space_id AND id = NEW.chapter_id);
  INSERT INTO chapter_revisions VALUES(NEW.space_id, NEW.chapter_id, NEW.expected_revision + 1,
    NEW.actor_id, NEW.mutation_id, NEW.content, NEW.word_count, NEW.count_version, NEW.origin, NEW.committed_at, NEW.rich_document);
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
