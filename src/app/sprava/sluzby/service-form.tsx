"use client";

import { useActionState } from "react";
import type { ManagedService } from "@/modules/services";
import { texts } from "@/texts/cs";
import { type AdminFormState, saveServiceAction } from "../admin-actions";
import { FormMessage } from "../form-message";

const initial: AdminFormState = { status: "idle" };

// New service (no service given) or edit of an existing one (spec M-7). The server checks the ranges (M-7/AK2).
export function ServiceForm({ service }: { service?: ManagedService }) {
  const [state, action, pending] = useActionState(saveServiceAction, initial);
  const t = texts.services;
  const id = (field: string) => `${field}-${service?.id ?? "new"}`;
  // After an error the fields show what was sent (React resets the form to its default values).
  const sent = state.status === "error" ? state.values : null;
  const value = (name: "name" | "description" | "durationMinutes" | "priceCzk") => (sent ? (sent[name] ?? "") : (service?.[name] ?? ""));

  return (
    <form action={action}>
      <FormMessage state={state} />
      {service && <input type="hidden" name="serviceId" value={service.id} />}
      <p>
        <label htmlFor={id("name")}>{t.name}</label>
        <input id={id("name")} name="name" required maxLength={80} defaultValue={value("name")} />
      </p>
      <p>
        <label htmlFor={id("description")}>{t.description}</label>
        <textarea id={id("description")} name="description" required maxLength={500} defaultValue={value("description")} />
      </p>
      <p>
        <label htmlFor={id("duration")}>{t.duration}</label>
        <input id={id("duration")} name="durationMinutes" inputMode="numeric" required defaultValue={value("durationMinutes")} />
      </p>
      <p>
        <label htmlFor={id("price")}>{t.price}</label>
        <input id={id("price")} name="priceCzk" inputMode="numeric" required defaultValue={value("priceCzk")} />
      </p>
      <button type="submit" disabled={pending}>
        {service ? t.save : t.add}
      </button>
    </form>
  );
}
