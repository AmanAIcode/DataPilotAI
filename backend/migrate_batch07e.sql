CREATE TABLE IF NOT EXISTS source_history(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,user_id bigint NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,kind text NOT NULL,source_id text NOT NULL,mode text NOT NULL,payload jsonb NOT NULL);
CREATE INDEX IF NOT EXISTS source_history_lookup ON source_history(user_id,kind,source_id,mode,id DESC);
