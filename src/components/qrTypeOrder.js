// Los tipos más usados van primero; el resto conserva su orden original.
export const PRIORITY_TYPE_IDS = ["url", "whatsapp", "wifi", "instagram", "text", "email"];

export function orderTypes(types) {
  const priority = PRIORITY_TYPE_IDS
    .map((id) => types.find((type) => type.id === id))
    .filter(Boolean);
  const rest = types.filter((type) => !PRIORITY_TYPE_IDS.includes(type.id));
  return [...priority, ...rest];
}
