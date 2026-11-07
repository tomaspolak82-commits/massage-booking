-- Application role for the LOCAL and CI test databases only (never the deployed one).
-- Local, once, as the postgres superuser:
--   & "C:\Program Files\PostgreSQL\18\bin\psql.exe" -U postgres -d massage_booking_test -f scripts/db/runtime-role-test.sql
-- CI runs it in .github/workflows/check.yml. The password is a throwaway for localhost, like ci_only_password.
-- Membership lets the tests switch to this role (SET ROLE massage_runtime) and check what it may not do.
CREATE ROLE massage_runtime LOGIN PASSWORD 'local_test_only_runtime';
GRANT massage_runtime TO massage_app;
