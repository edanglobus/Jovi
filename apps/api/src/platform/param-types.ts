// Remembers which types the params of a SQL text have. With `prepare: false` (the transaction pooler,
// B175) the driver asks the database for them before every query, a round trip each time; the answer
// is the same every time, so one ask per text is enough.
import type postgres from "postgres";

/** Our SQL texts are written in code, so there are a few hundred. A stop, not a size to tune. */
const MAX_TEXTS = 2_000;

type Send = (text: string, params: readonly unknown[]) => Promise<postgres.RowList<never[]>>;

export interface ParamTypes {
  /** Sends one query, with the types of its params when an earlier call learned them. */
  run(send: Send, text: string, params: readonly unknown[]): Promise<postgres.RowList<never[]>>;
}

export function createParamTypes(
  typed: (value: unknown, type: number) => unknown,
  maxTexts = MAX_TEXTS,
): ParamTypes {
  const typesOf = new Map<string, readonly number[]>();
  return {
    async run(send, text, params) {
      if (params.length === 0) return send(text, params);
      const known = typesOf.get(text);
      if (known?.length === params.length) {
        try {
          return await send(
            text,
            params.map((value, index) => typed(value, known[index] as number)),
          );
        } catch (error) {
          // A migration may have changed a type: the next call asks again. A change that raises no error
          // is covered by the deploy: new code starts with nothing remembered.
          typesOf.delete(text);
          throw error;
        }
      }
      const rows = await send(text, params);
      if (typesOf.size < maxTexts) typesOf.set(text, rows.statement.types);
      return rows;
    },
  };
}
