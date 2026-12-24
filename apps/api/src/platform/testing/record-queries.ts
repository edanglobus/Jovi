import type { Db, Query } from "../db";

/** The same database; keeps the text and params of every query it runs in `queries`. */
export function recordQueries(db: Db, queries: string[]): Db {
  const recording =
    (query: Query): Query =>
    (text, params = []) => {
      queries.push(`${text} [${params.join(", ")}]`);
      return query(text, params);
    };
  return {
    ...db,
    asCaller: (userId, work) => db.asCaller(userId, (query) => work(recording(query))),
    asSystem: (work) => db.asSystem((query) => work(recording(query))),
  };
}
