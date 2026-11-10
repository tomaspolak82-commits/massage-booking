import type { AuditAction, StoredAuditEntry } from "@/modules/audit";
import { texts } from "@/texts/cs";
import { formatDateTime, formatDay } from "../../format";

const t = texts.audit;

// Every action has its Czech text: a new action without one does not compile (spec M-9/AK1, plan phase 6, T7).
export const ACTION_TEXTS: Record<AuditAction, string> = t.actions;

type Fields = typeof t.fields;
const isField = (key: string): key is keyof Fields => key in t.fields;
const isPersonal = (key: string): key is keyof typeof t.personal => key in t.personal;
const isCardField = (key: string): key is keyof typeof t.cardFields => key in t.cardFields;

// One stored value as the owner reads it; codes become words, instants Prague time (R-16).
function shown(key: keyof Fields, value: string | undefined, clientNames: Record<string, string>): string {
  if (value === undefined || value === "") return t.blank;
  switch (key) {
    // A client is never deleted (M-6/AK3), so its card's name is always there; an unknown ID shows as blank.
    case "clientId":
      return clientNames[value] ?? t.blank;
    case "noteDate":
      return formatDay(value);
    case "startsAt":
    case "endsAt":
      return formatDateTime(new Date(value));
    case "status":
      return value in texts.status ? texts.status[value as keyof typeof texts.status] : value;
    case "location":
      return value in texts.admin.places ? texts.admin.places[value as keyof typeof texts.admin.places] : value;
    case "source":
      return value in texts.admin.detail.sources ? texts.admin.detail.sources[value as keyof typeof texts.admin.detail.sources] : value;
    case "cancelledBy":
      return value in texts.admin.detail.cancelledBy ? texts.admin.detail.cancelledBy[value as keyof typeof texts.admin.detail.cancelledBy] : value;
    case "active":
      return value === "true" ? t.yes : t.no;
    case "closed":
      return value === "yes" ? t.yes : t.no;
    case "durationMinutes":
    case "serviceDurationMinutes":
      return `${value} ${texts.booking.minutes}`;
    case "priceCzk":
    case "servicePriceCzk":
      return `${value} ${texts.booking.currency}`;
    default:
      return value;
  }
}

// The changes of one entry, one line each: "label: before → after", or only the value when the entry is a creation
// or a removal (spec M-9/AK1). A changed personal field is named without values (question 82). The service ID is
// left out: the owner reads the service's name, length and price (question 83). The client is shown by its card's
// name (plan phase 7, T5); the note's ID means nothing to the owner, its date of the massage does.
export function changeLines(entry: Pick<StoredAuditEntry, "before" | "after">, clientNames: Record<string, string> = {}): string[] {
  const before = entry.before ?? {};
  const after = entry.after ?? {};
  const lines: string[] = [];
  for (const key of [...new Set([...Object.keys(before), ...Object.keys(after)])]) {
    if (key === "serviceId" || key === "noteId") continue;
    if (key === "changedPersonal" || key === "changed") {
      const name = (field: string) => (isPersonal(field) ? t.personal[field] : isCardField(field) ? t.cardFields[field] : field);
      lines.push(`${t.personalChanged}${(after[key] ?? "").split(",").map(name).join(", ")}`);
      continue;
    }
    const label = isField(key) ? t.fields[key] : key;
    const field = isField(key) ? key : null;
    const value = (values: Record<string, string>) => (field ? shown(field, values[key], clientNames) : (values[key] ?? t.blank));
    // A value kept on both sides only names the thing (the date of an edited note): shown once, without an arrow.
    if (entry.before && entry.after && before[key] === after[key]) lines.push(`${label}: ${value(after)}`);
    else if (entry.before && entry.after) lines.push(`${label}: ${value(before)} → ${value(after)}`);
    else lines.push(`${label}: ${value(entry.after ? after : before)}`);
  }
  return lines;
}
