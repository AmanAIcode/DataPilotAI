CREATE TABLE IF NOT EXISTS app_users (id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,email text UNIQUE NOT NULL,name text NOT NULL,workspace text NOT NULL DEFAULT 'DataPilot Workspace',salt text NOT NULL,password_hash text NOT NULL);
CREATE TABLE IF NOT EXISTS app_sessions (token_hash text PRIMARY KEY,user_id bigint NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,expires_at timestamptz NOT NULL);
CREATE TABLE IF NOT EXISTS app_history (id text PRIMARY KEY,user_id bigint NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,mode text NOT NULL CHECK(mode IN ('analytics','developer','agent')),created double precision NOT NULL,payload jsonb NOT NULL,favorite boolean NOT NULL DEFAULT false);
CREATE INDEX IF NOT EXISTS app_history_owner_mode ON app_history(user_id,mode,created DESC);
CREATE TABLE IF NOT EXISTS app_imports (name text PRIMARY KEY);
