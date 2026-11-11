-- Privileges of the application role massage_runtime (docs/plany/plan-phase-2.md, decision 7).
-- Applied by scripts/db/migrate.mjs after every migration, when the role exists. Idempotent.
-- A new table means new lines here in the same commit; without them the app cannot use the table.
-- No privilege to change the schema; the audit log can only be added to and read.
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM massage_runtime;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM massage_runtime;
GRANT USAGE ON SCHEMA public TO massage_runtime;

-- Services can be deleted only while no booking points to them (foreign key, spec R-15).
GRANT SELECT, INSERT, UPDATE, DELETE ON services TO massage_runtime;
-- The owner deletes a booking for good (spec M-11, plan phase 6, T6); the audit log stays insert-only.
GRANT SELECT, INSERT, UPDATE, DELETE ON bookings TO massage_runtime;
GRANT SELECT, INSERT ON audit_log TO massage_runtime;
GRANT SELECT ON owner TO massage_runtime;
GRANT SELECT, INSERT, DELETE ON sessions TO massage_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON login_attempts TO massage_runtime;
GRANT USAGE ON SEQUENCE audit_log_id_seq, login_attempts_id_seq TO massage_runtime;
-- Schedule, rules and contact have a fixed number of rows: the app only changes them (spec M-8).
GRANT SELECT, UPDATE ON weekly_schedule, booking_rules, contact TO massage_runtime;
-- Blocks are added and removed, never changed (spec M-5, plan phase 6, T5).
GRANT SELECT, INSERT, DELETE ON blocks TO massage_runtime;
-- Protection against robots (spec R-18): used ALTCHA solutions and saved bookings per IP; old rows are deleted.
GRANT SELECT, INSERT, DELETE ON altcha_used_challenges, booking_submissions TO massage_runtime;
-- Card file (spec M-6, plan phase 7, T7): clients are created and changed; one without bookings may be deleted
-- (M-6/AK8, plan phase 9, T5; the foreign key from bookings refuses the others);
-- notes are added, changed and deleted (M-6/AK5).
GRANT SELECT, INSERT, UPDATE, DELETE ON clients TO massage_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON client_notes TO massage_runtime;
