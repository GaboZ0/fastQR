// Cliente de Supabase falso y mínimo para probar funciones sin red (solo para tests).
type Row = Record<string, any>;
type RpcHandler = (args: Row) => { data?: unknown; error?: unknown } | Promise<{ data?: unknown; error?: unknown }>;
export function fakeAdmin(tables: Record<string, Row[]>, rpcs: Record<string, RpcHandler> = {}) {
  const log: Array<{ table: string; op: string; row?: Row }> = [];
  const rpcCalls: Array<{ fn: string; args: Row }> = [];
  // rpc falso: llama al manejador registrado (o devuelve error si la función no está definida).
  const rpc = async (fn: string, args: Row = {}) => {
    rpcCalls.push({ fn, args });
    const h = rpcs[fn];
    if (!h) return { data: null, error: { message: "rpc no definida" } };
    const r = await h(args);
    return { data: r.data ?? null, error: r.error ?? null };
  };
  const from = (table: string) => {
    tables[table] ??= [];
    let rows = tables[table];
    let op = "select"; let payload: Row | undefined; let ignoreDup: string | undefined;
    const filters: Array<(r: Row) => boolean> = [];
    const q: any = {
      select: () => q,
      eq: (c: string, v: unknown) => (filters.push((r) => r[c] === v), q),
      in: (c: string, v: unknown[]) => (filters.push((r) => v.includes(r[c])), q),
      gt: (c: string, v: string) => (filters.push((r) => r[c] != null && String(r[c]) > v), q),
      lte: (c: string, v: string) => (filters.push((r) => r[c] != null && String(r[c]) <= v), q),
      order: () => q, limit: () => q,
      upsert: (row: Row, o?: { onConflict?: string; ignoreDuplicates?: boolean }) => { op = "upsert"; payload = row; ignoreDup = o?.onConflict; return q; },
      insert: (row: Row) => { op = "insert"; payload = row; return q; },
      update: (row: Row) => { op = "update"; payload = row; return q; },
      delete: () => { op = "delete"; return q; },
      maybeSingle: () => run().then((r) => ({ data: r.data?.[0] ?? null, error: r.error })),
      then: (res: any, rej: any) => run().then(res, rej),
    };
    const matching = () => rows.filter((r) => filters.every((f) => f(r)));
    const run = async (): Promise<{ data: Row[] | null; error: unknown }> => {
      if (op === "select") return { data: matching().map((r) => ({ ...r })), error: null };
      if (op === "insert") { rows.push({ id: payload!.id ?? `${table}-${rows.length + 1}`, ...payload }); log.push({ table, op, row: payload }); return { data: [payload!], error: null }; }
      if (op === "upsert") {
        if (ignoreDup && rows.some((r) => r[ignoreDup!] === payload![ignoreDup!])) return { data: [], error: null };
        const row = { id: `${table}-${rows.length + 1}`, ...payload }; rows.push(row); log.push({ table, op, row }); return { data: [row], error: null };
      }
      if (op === "update") { matching().forEach((r) => Object.assign(r, payload)); log.push({ table, op, row: payload }); return { data: null, error: null }; }
      const keep = rows.filter((r) => !filters.every((f) => f(r))); tables[table] = keep; rows = keep; log.push({ table, op }); return { data: null, error: null };
    };
    return q;
  };
  return { from, rpc, tables, log, rpcCalls };
}
