BEGIN;
CREATE TABLE IF NOT EXISTS intelligence_datasets (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 user_id bigint NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
 name text NOT NULL,
 rows jsonb NOT NULL
);
CREATE INDEX IF NOT EXISTS intelligence_owner ON intelligence_datasets(user_id);
COMMIT;
