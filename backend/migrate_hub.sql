CREATE TABLE IF NOT EXISTS pilot_state (
 user_id bigint REFERENCES app_users(id) ON DELETE CASCADE,
 section text NOT NULL,
 data jsonb NOT NULL,
 PRIMARY KEY(user_id,section)
);
CREATE TABLE IF NOT EXISTS pilot_boards (
 id uuid PRIMARY KEY,
 owner_id bigint NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
 recipient bigint REFERENCES app_users(id) ON DELETE SET NULL,
 data jsonb NOT NULL,
 updated timestamptz NOT NULL DEFAULT now(),
 archived boolean NOT NULL DEFAULT false
);
CREATE INDEX IF NOT EXISTS pilot_owner ON pilot_boards(owner_id);
CREATE INDEX IF NOT EXISTS pilot_recipient ON pilot_boards(recipient);
CREATE TABLE IF NOT EXISTS pilot_factors (
 user_id bigint PRIMARY KEY REFERENCES app_users(id) ON DELETE CASCADE,
 secret bytea NOT NULL, recovery text NOT NULL, last_step bigint,
 challenge text UNIQUE, expires timestamptz, attempts integer NOT NULL DEFAULT 0
);
