# Workspace upgrade

Apply migrate_hub.sql to the application database before deploying the API.
Grant SELECT, INSERT, UPDATE and DELETE on pilot_state, pilot_boards and
pilot_factors to the application role. Keep the existing SOURCE_ENCRYPTION_KEY
stable and backed up separately. Losing the key prevents authenticator
verification and access to encrypted database connections. A recovery key
can still disable two-step verification after primary sign-in.

A shared snapshot contains titles, labels and values for every chart. It
never grants database or file access. Revoking stops future reads but cannot
recall exported copies. Accounts should confirm recipient identity before
sharing sensitive data. Archive on a source is a library filter. Removing
a source permanently deletes the saved source and its history. Dashboard
copies are independent and have their own trash.
