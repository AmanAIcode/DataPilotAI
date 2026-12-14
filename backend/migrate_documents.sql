CREATE TABLE IF NOT EXISTS source_documents(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,user_id bigint NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,name text NOT NULL,pages jsonb NOT NULL);
CREATE INDEX IF NOT EXISTS source_documents_owner ON source_documents(user_id);
