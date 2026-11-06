-- Local PostgreSQL setup: app user + development and test databases.
-- Run as the postgres superuser; the password is passed as a psql variable, never stored in this file:
--   psql -U postgres -v app_password="<password>" -f scripts/db/setup-local.sql
CREATE ROLE massage_app LOGIN PASSWORD :'app_password';
CREATE DATABASE massage_booking_dev OWNER massage_app;
CREATE DATABASE massage_booking_test OWNER massage_app;
