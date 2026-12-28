-- Up Migration
CREATE TABLE exercise_notes (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  exercise_id uuid NOT NULL REFERENCES exercises(id) ON DELETE CASCADE,
  note text NOT NULL CHECK (btrim(note) <> ''),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, exercise_id)
);
CREATE INDEX exercise_notes_exercise_id_idx ON exercise_notes(exercise_id);

-- Down Migration
DROP TABLE exercise_notes;
