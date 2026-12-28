// In-memory Supabase stand-in that truncates responses at `maxRows`, like hosted PostgREST.
// Records every request so tests can assert on round trips.
let nextId = 0;

export function cappedSupabase(tables, { maxRows = 1000 } = {}) {
  const requests = [];
  return {
    tables,
    requests,
    from(table) {
      tables[table] ??= [];
      const filters = [];
      const orders = [];
      let op = "select";
      let payload = null;
      let window = null;
      let returning = false;
      let single = false;
      const builder = {
        select: () => {
          if (op !== "select") returning = true;
          return builder;
        },
        insert: (rows) => ((op = "insert"), (payload = rows), builder),
        upsert: (rows, { onConflict = "id" } = {}) => ((op = "upsert"), (payload = { rows, onConflict }), builder),
        update: (values) => ((op = "update"), (payload = values), builder),
        delete: () => ((op = "delete"), builder),
        order: (column, { ascending = true } = {}) => (orders.push([column, ascending ? 1 : -1]), builder),
        range: (from, to) => ((window = [from, to + 1]), builder),
        limit: (count) => ((window = [0, count]), builder),
        eq: (column, value) => (filters.push((row) => row[column] === value), builder),
        is: (column, value) => (filters.push((row) => (row[column] ?? null) === value), builder),
        single: () => ((single = true), builder),
        maybeSingle: () => ((single = true), builder),
        not: (column, _op, value) => (filters.push((row) => row[column] !== value), builder),
        in: (column, values) => (filters.push((row) => values.includes(row[column])), builder),
        then(resolve, reject) {
          try {
            requests.push({ table, op });
            const done = (result) => resolve(single ? { ...result, data: [result.data ?? []].flat()[0] ?? null } : result);
            const rows = tables[table];
            const matched = rows.filter((row) => filters.every((filter) => filter(row)));
            if (op === "insert") {
              const inserted = (Array.isArray(payload) ? payload : [payload]).map((row) => ({
                id: `id-${(nextId += 1)}`,
                ...row,
              }));
              rows.push(...inserted);
              done({ data: returning ? inserted : null, error: null });
              return;
            }
            if (op === "upsert") {
              for (const row of Array.isArray(payload.rows) ? payload.rows : [payload.rows]) {
                const existing = rows.find((candidate) => candidate[payload.onConflict] === row[payload.onConflict]);
                if (existing) Object.assign(existing, row);
                else rows.push({ ...row });
              }
              done({ data: null, error: null });
              return;
            }
            if (op === "update") {
              matched.forEach((row) => Object.assign(row, payload));
              done({ data: returning ? matched : null, error: null });
              return;
            }
            if (op === "delete") {
              tables[table] = rows.filter((row) => !matched.includes(row));
              done({ data: null, error: null });
              return;
            }
            const sorted = [...matched].sort((a, b) => {
              for (const [column, direction] of orders) {
                if (a[column] < b[column]) return -direction;
                if (a[column] > b[column]) return direction;
              }
              return 0;
            });
            const [from, to] = window ?? [0, sorted.length];
            done({ data: sorted.slice(from, Math.min(to, from + maxRows)), error: null });
          } catch (error) {
            reject(error);
          }
        },
      };
      return builder;
    },
  };
}
