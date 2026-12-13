BEGIN;
ALTER TABLE app_history DROP CONSTRAINT IF EXISTS app_history_mode_check;
ALTER TABLE app_history ADD CONSTRAINT app_history_mode_check CHECK (mode IN ('analytics','developer','agent'));
COMMIT;
