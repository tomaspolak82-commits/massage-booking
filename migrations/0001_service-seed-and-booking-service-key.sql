-- Foreign key between modules: a booking always points to an existing service.
-- Kept out of the Drizzle schema so bookings/db/schema.ts does not import the services table (rule A-3).
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_service_id_services_id_fk" FOREIGN KEY ("service_id") REFERENCES "services"("id");
--> statement-breakpoint
-- The only service of phase 2 (fictional data, spec: "Data jsou jen vymyšlená"). Stable id, editing services is phase 4.
INSERT INTO "services" ("id", "name", "description", "duration_minutes", "price_czk", "active")
VALUES ('6f1d2c3a-8b4e-4c5d-9a7f-2e3b4c5d6e7f', 'Klasická masáž zad', 'Uvolňující masáž zad a šíje.', 60, 700, true);
