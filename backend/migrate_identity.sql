CREATE TABLE IF NOT EXISTS app_identities (
    provider text NOT NULL CHECK (provider IN ('google','passkey')),
    subject text NOT NULL,
    user_id bigint NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
    public_key bytea,
    sign_count bigint NOT NULL DEFAULT 0,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (provider, subject),
    UNIQUE (user_id, provider)
);
