// Gate helpers for race tests on two connections (B63, B68): hold a row, line calls up behind
// it in a known order, then let go. Test code only (`pnpm test:db`).
import type postgres from "postgres";

// Below the API's lock_timeout (3 s), so a stuck gate fails here and not as an API error.
const GATE_WAIT_MS = 1_000;

/**
 * How many backends wait on the holder: blocked by it, or queued behind a backend that is.
 * Postgres queues the second row waiter behind the first (tuple lock), not behind the holder.
 */
export async function waitingBehind(admin: postgres.Sql, holderPid: number) {
  const rows = await admin`
    with recursive behind as (
      select a.pid from pg_stat_activity a where ${holderPid}::int = any (pg_blocking_pids(a.pid))
      union
      select a.pid from pg_stat_activity a join behind b on b.pid = any (pg_blocking_pids(a.pid))
    )
    select count(*)::int as waiting from behind`;
  return (rows[0]?.waiting ?? 0) as number;
}

export async function untilWaiting(admin: postgres.Sql, holderPid: number, want: number) {
  const deadline = Date.now() + GATE_WAIT_MS;
  let seen = await waitingBehind(admin, holderPid);
  while (seen !== want && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 10));
    seen = await waitingBehind(admin, holderPid);
  }
  if (seen !== want) {
    throw new Error(
      `gate: wanted ${want} calls waiting behind pid ${holderPid}, saw ${seen} after ${GATE_WAIT_MS} ms`,
    );
  }
}

/**
 * Holds the job row, starts the calls one by one and waits until each one waits behind it, then
 * lets go. Postgres hands the row out in queue order, so the first call surely gets it first.
 */
export function inOrderAtJobRow(
  admin: postgres.Sql,
  jobId: string,
  calls: (() => Response | Promise<Response>)[],
) {
  return inOrderAtRow(
    admin,
    (tx) => tx`select 1 from jobs.jobs where id = ${jobId} for update`,
    calls,
  );
}

/** Same gate on the person's `identity.users` row (B356: account delete against join or create). */
export function inOrderAtUserRow(
  admin: postgres.Sql,
  userId: string,
  calls: (() => Response | Promise<Response>)[],
) {
  return inOrderAtRow(
    admin,
    (tx) => tx`select 1 from identity.users where id = ${userId} for update`,
    calls,
  );
}

/** The same gate on any row: `lockRow` takes the lock that the calls run into. */
export async function inOrderAtRow(
  admin: postgres.Sql,
  lockRow: (tx: postgres.TransactionSql) => Promise<unknown>,
  calls: (() => Response | Promise<Response>)[],
) {
  let release: () => void = () => undefined;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let held: (pid: number) => void = () => undefined;
  let failed: (error: unknown) => void = () => undefined;
  const isHeld = new Promise<number>((resolve, reject) => {
    held = resolve;
    failed = reject;
  });
  const holder = admin.begin(async (tx) => {
    const [me] = await tx`select pg_backend_pid() as pid`;
    await lockRow(tx);
    held(me?.pid as number);
    await gate;
  });
  holder.catch(failed);
  const started: Promise<Response>[] = [];
  try {
    const holderPid = await isHeld;
    for (const call of calls) {
      started.push(Promise.resolve(call()));
      await untilWaiting(admin, holderPid, started.length);
    }
  } finally {
    release();
    await holder;
  }
  return Promise.all(started);
}

/** No answer is a crash: no 500 and no deadlock (40P01) leaking out. Throws, so the test fails. */
export async function expectNoCrash(answers: Response[]) {
  for (const answer of answers) {
    const text = await answer.clone().text();
    if (answer.status === 500 || text.includes("40P01")) {
      throw new Error(`crash: answer ${answer.status} ${text}`);
    }
  }
}
