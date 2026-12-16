CREATE TABLE IF NOT EXISTS ai_daily_usage (day date NOT NULL,user_id bigint NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,requests integer NOT NULL CHECK(requests>=0),PRIMARY KEY(day,user_id));
