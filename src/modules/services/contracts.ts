import { z } from "zod";

// Services module: what other parts of the app may see (docs/architecture.md, "Tvar modulu").
export type Service = {
  id: string;
  name: string;
  description: string;
  durationMinutes: number;
  priceCzk: number;
};

export type ServiceError = "SERVICE_NOT_FOUND";

// The owner's view of the catalogue (spec M-7): also inactive services.
export type ManagedService = Service & { active: boolean };

// Form fields arrive as text. A number is only digits, so an empty field never becomes 0.
const wholeNumber = z.string().trim().regex(/^[0-9]{1,6}$/);

// Ranges: spec M-7/AK2; the database checks the same ranges (migrations/0006).
export const ServiceInput = z.object({
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().min(1).max(500),
  durationMinutes: wholeNumber.pipe(z.coerce.number<string>().int().min(15).max(240).multipleOf(5)),
  priceCzk: wholeNumber.pipe(z.coerce.number<string>().int().min(0).max(20000)),
});

export type ManageServiceError = "NOT_LOGGED_IN" | "INVALID_INPUT" | "SERVICE_NOT_FOUND" | "SERVICE_IN_USE";
