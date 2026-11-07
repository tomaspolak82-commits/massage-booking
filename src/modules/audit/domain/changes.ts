// Spec L-1/AK4: an audit entry of a change holds only the values that changed. Nothing changed: null (no entry).
type Values = Record<string, string>;

export function changedValues(before: Values, after: Values): { before: Values; after: Values } | null {
  const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter((key) => before[key] !== after[key]);
  if (keys.length === 0) return null;
  const pick = (values: Values) => Object.fromEntries(keys.filter((key) => key in values).map((key) => [key, values[key]]));
  return { before: pick(before), after: pick(after) };
}
