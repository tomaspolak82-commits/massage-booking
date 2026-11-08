"use client";

import { useActionState } from "react";
import type { ManagedService } from "@/modules/services";
import { texts } from "@/texts/cs";
import { type AdminFormState, deleteServiceAction, setServiceActiveAction } from "../admin-actions";
import { FormMessage } from "../form-message";

const initial: AdminFormState = { status: "idle" };

// Switch a service off or on again, or delete one nobody has booked (spec R-15, M-7/AK4).
export function ServiceActions({ service }: { service: ManagedService }) {
  const [activeState, activeAction, activePending] = useActionState(setServiceActiveAction, initial);
  const [deleteState, deleteAction, deletePending] = useActionState(deleteServiceAction, initial);
  const t = texts.services;

  return (
    <>
      <form action={activeAction}>
        {activeState.status === "error" && <FormMessage state={activeState} />}
        <input type="hidden" name="serviceId" value={service.id} />
        <input type="hidden" name="active" value={String(!service.active)} />
        <button type="submit" disabled={activePending} aria-label={`${service.active ? t.deactivate : t.activate}: ${service.name}`}>
          {service.active ? t.deactivate : t.activate}
        </button>
      </form>
      <form action={deleteAction}>
        {deleteState.status === "error" && <FormMessage state={deleteState} />}
        <p>{t.deleteHint}</p>
        <input type="hidden" name="serviceId" value={service.id} />
        <button type="submit" disabled={deletePending} aria-label={`${t.delete}: ${service.name}`}>
          {t.delete}
        </button>
      </form>
    </>
  );
}
