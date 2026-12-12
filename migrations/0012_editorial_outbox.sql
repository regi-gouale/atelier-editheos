-- Prepared events only. No email/SMS delivery or external notification is enabled.
CREATE TABLE editorial_outbox (
 space_id TEXT NOT NULL, actor_id TEXT NOT NULL, mutation_id TEXT NOT NULL,
 topic TEXT NOT NULL DEFAULT 'review.changed', delivered_at TEXT,
 PRIMARY KEY(space_id,actor_id,mutation_id),
 FOREIGN KEY(space_id,actor_id,mutation_id) REFERENCES editorial_mutations(space_id,actor_id,mutation_id)
);
CREATE TRIGGER editorial_event AFTER INSERT ON editorial_mutations BEGIN
 INSERT INTO editorial_outbox(space_id,actor_id,mutation_id) VALUES(NEW.space_id,NEW.actor_id,NEW.mutation_id);
END;
