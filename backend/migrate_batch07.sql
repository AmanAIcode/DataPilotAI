BEGIN;
ALTER TABLE app_users ADD COLUMN IF NOT EXISTS role text NOT NULL DEFAULT 'analyst' CHECK (role IN ('viewer','analyst','admin'));
CREATE TABLE IF NOT EXISTS app_audit (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 user_id bigint NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
 created_at timestamptz NOT NULL DEFAULT now(),
 route text NOT NULL,
 status integer NOT NULL,
 elapsed_ms integer NOT NULL
);
CREATE INDEX IF NOT EXISTS app_audit_owner ON app_audit(user_id,id DESC);
COMMIT;
