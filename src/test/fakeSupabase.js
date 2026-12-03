// Supabase en memoria para tests: imita lo justo de PostgREST (select/eq/is/order/range/insert/update/delete/single)
// y de las reglas de la migración de carpetas (nombre único, tope de 50, borrar carpeta deja los QR sin carpeta).
const FOLDER_CAP = 50;
const DUPLICATE = { code: "23505", message: 'duplicate key value violates unique constraint "qr_folders_user_name_uidx"' };
const sameName = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();

export function createFakeSupabase(seed = {}, { errors = {} } = {}) {
  const tables = {};
  for (const [name, rows] of Object.entries(seed)) tables[name] = rows.map((row) => ({ ...row }));
  const log = [];
  let counter = 0;

  function from(table) {
    tables[table] ||= [];
    const state = { table, op: "select", cols: null, filters: [], orders: [], range: null, payload: null, single: false };

    const run = () => {
      log.push({ table, op: state.op, cols: state.cols, filters: state.filters.map((f) => f.label), range: state.range, payload: state.payload });
      const injected = errors[`${table}.${state.op}`];
      if (injected) return { data: null, error: injected };
      const matches = (row) => state.filters.every((f) => f.test(row));

      if (state.op === "insert") {
        const row = { id: `${table}-${++counter}`, created_at: new Date(2026, 11, 1, 0, counter).toISOString(), ...state.payload };
        if (table === "qr_folders") {
          const mine = tables[table].filter((r) => r.user_id === row.user_id);
          if (mine.length >= FOLDER_CAP) return { data: null, error: { code: "P0001", message: "FOLDER_LIMIT_REACHED" } };
          if (mine.some((r) => sameName(r.name, row.name))) return { data: null, error: DUPLICATE };
        }
        tables[table].push(row);
        return { data: state.single ? row : [row], error: null };
      }
      if (state.op === "update") {
        const rows = tables[table].filter(matches);
        if (table === "qr_folders" && state.payload.name !== undefined) {
          const clash = tables[table].some((r) => !rows.includes(r) && r.user_id === rows[0]?.user_id && sameName(r.name, state.payload.name));
          if (clash) return { data: null, error: DUPLICATE };
        }
        rows.forEach((row) => Object.assign(row, state.payload));
        return { data: state.single ? rows[0] ?? null : rows, error: null };
      }
      if (state.op === "delete") {
        const removed = tables[table].filter(matches);
        tables[table] = tables[table].filter((row) => !removed.includes(row));
        if (table === "qr_folders") {
          for (const other of ["qr_history", "dynamic_qrs", "short_links"]) {
            (tables[other] || []).forEach((row) => { if (removed.some((f) => f.id === row.folder_id)) row.folder_id = null; });
          }
        }
        return { data: null, error: null };
      }
      let rows = tables[table].filter(matches);
      for (const { column, ascending } of [...state.orders].reverse()) {
        rows = [...rows].sort((a, b) => (a[column] > b[column] ? 1 : a[column] < b[column] ? -1 : 0) * (ascending ? 1 : -1));
      }
      if (state.range) rows = rows.slice(state.range[0], state.range[1] + 1);
      return { data: rows.map((row) => ({ ...row })), error: null };
    };

    const api = {
      select(cols) { state.cols = cols; return api; },
      insert(payload) { state.op = "insert"; state.payload = payload; return api; },
      update(payload) { state.op = "update"; state.payload = payload; return api; },
      delete() { state.op = "delete"; return api; },
      eq(column, value) { state.filters.push({ label: `eq:${column}=${value}`, test: (row) => row[column] === value }); return api; },
      is(column, value) { state.filters.push({ label: `is:${column}=${value}`, test: (row) => (row[column] ?? null) === value }); return api; },
      order(column, { ascending = true } = {}) { state.orders.push({ column, ascending }); return api; },
      range(start, end) { state.range = [start, end]; return api; },
      single() { state.single = true; return api; },
      then(resolve, reject) { return Promise.resolve().then(run).then(resolve, reject); },
    };
    return api;
  }

  return { client: { from }, tables, log };
}
