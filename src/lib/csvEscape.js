// Escape de celdas CSV compartido. Neutraliza las fórmulas (=, +, -, @, tab, CR, salto de línea) para que Excel/Sheets
// no las ejecuten, y entrecomilla lo que lleve comas, comillas o saltos de línea.
function guard(value) {
  return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
}

export function csvCell(value) {
  if (value === null || value === undefined || value === "") return "";
  const text = typeof value === "number" ? String(value) : guard(String(value));
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export const csvRow = (values) => values.map(csvCell).join(",");
