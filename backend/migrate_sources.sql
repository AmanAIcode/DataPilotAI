CREATE TABLE IF NOT EXISTS user_sources (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 user_id bigint NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
 name text NOT NULL,
 secret text NOT NULL
);
CREATE INDEX IF NOT EXISTS user_sources_owner ON user_sources(user_id);
