// Services module: what other parts of the app may see (docs/architecture.md, "Tvar modulu").
export type Service = {
  id: string;
  name: string;
  description: string;
  durationMinutes: number;
  priceCzk: number;
};

export type ServiceError = "SERVICE_NOT_FOUND";
