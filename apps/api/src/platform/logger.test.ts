import { describe, expect, it } from "vitest";
import { z } from "zod";
import { createLogger, type LogLevel, redact } from "./logger";

function capture(minLevel: LogLevel = "debug") {
  const lines: Record<string, unknown>[] = [];
  const logger = createLogger(minLevel, {}, (line) => lines.push(JSON.parse(line)));
  return { logger, lines };
}

describe("logger", () => {
  it("writes one JSON line with severity, message, time and fields", () => {
    const { logger, lines } = capture();

    logger.info("job closed", { jobId: "j1" });

    expect(lines[0]).toMatchObject({ severity: "INFO", message: "job closed", jobId: "j1" });
    expect(typeof lines[0]?.time).toBe("string");
  });

  it("skips messages below the minimum level", () => {
    const { logger, lines } = capture("warn");

    logger.info("not shown");

    expect(lines).toHaveLength(0);
  });

  it("maps levels to Cloud Logging severities", () => {
    const { logger, lines } = capture();

    logger.debug("a");
    logger.warn("b");
    logger.error("c");
    logger.fatal("d");

    expect(lines.map((line) => line.severity)).toEqual(["DEBUG", "WARNING", "ERROR", "CRITICAL"]);
  });

  it("adds child fields to every line", () => {
    const { logger, lines } = capture();

    logger.child({ requestId: "r1" }).child({ businessId: "b1" }).info("hi");

    expect(lines[0]).toMatchObject({ requestId: "r1", businessId: "b1" });
  });

  it("serializes errors with their cause", () => {
    const { logger, lines } = capture();
    const cause = new Error("db down");

    logger.error("save failed", { error: new Error("insert failed", { cause }) });

    expect(lines[0]?.error).toMatchObject({
      name: "Error",
      message: "insert failed",
      cause: { message: "db down" },
    });
  });
});

describe("redact", () => {
  it("hides personal data and secrets at any depth", () => {
    const input = {
      jobId: "j1",
      customer: { id: "c1", phone: "+15550001111", address: "1 Main St" },
      headers: { authorization: "Bearer x" },
      apiKey: "k",
    };

    expect(redact(input)).toEqual({
      jobId: "j1",
      customer: { id: "c1", phone: "[redacted]", address: "[redacted]" },
      headers: { authorization: "[redacted]" },
      apiKey: "[redacted]",
    });
  });

  it("never lets caller fields replace severity, message or time", () => {
    const { logger, lines } = capture();

    logger.info("job closed", { message: "other", severity: "DEBUG", time: "x" });

    expect(lines[0]).toMatchObject({ severity: "INFO", message: "job closed" });
    expect(lines[0]?.time).not.toBe("x");
  });

  it("keeps dates readable", () => {
    const { logger, lines } = capture();

    logger.info("scheduled", { at: new Date("2026-12-12T10:00:00Z") });

    expect(lines[0]?.at).toBe("2026-12-12T10:00:00.000Z");
  });
});

describe("redact keys", () => {
  it("hides secret and personal keys", () => {
    expect(
      redact({
        serviceRoleKey: "k",
        dsn: "d",
        databaseUrl: "u",
        otp: "1",
        phone: "+1",
        jobId: "j",
      }),
    ).toEqual({
      serviceRoleKey: "[redacted]",
      dsn: "[redacted]",
      databaseUrl: "[redacted]",
      otp: "[redacted]",
      phone: "[redacted]",
      jobId: "j",
    });
  });

  it("cuts very deep objects instead of logging them raw", () => {
    const deep = { a: { b: { c: { d: { e: { phone: "+15550001111" } } } } } };

    expect(JSON.stringify(redact(deep))).not.toContain("+1555");
  });

  it("scrubs phones, emails and credentials inside error messages", () => {
    const error = new Error(
      'bad uuid: "+15550001111" for dana@example.com password=hunter2 postgres://u:pw@db/x',
    );

    const message = String((redact(error) as { message: string }).message);

    expect(message).not.toMatch(/15550001111|dana@example\.com|hunter2|u:pw/);
  });
});

// B742. Spec: agent-os/specs/2026-12-26-1810-unreadable-answers
describe("a ZodError in the log (B742)", () => {
  /** Every place where zod repeats a text: a record key, an unknown key, a value list, a message. */
  const answer = z.object({
    prices: z.record(z.string(), z.number()),
    extra: z.strictObject({ size: z.number() }),
    kind: z.enum(["Dana Ray"]),
    who: z.string().refine(() => false, "Rosa Diaz is not known"),
    job: z.object({ fields: z.array(z.object({ value: z.string() })) }),
  });
  const unreadable = {
    prices: { "Maria Lopez": "x" },
    extra: { size: 1, "Jose Garcia": 2 },
    kind: "other",
    who: "someone",
    job: { fields: [{ value: 3 }] },
  };
  const NAMES = /Maria|Lopez|Jose|Garcia|Dana|Rosa|Diaz/;

  function zodErrorOf(schema: z.ZodType, value: unknown): Error {
    try {
      schema.parse(value);
    } catch (error) {
      return error as Error;
    }
    throw new Error("the value was readable");
  }

  function logged(error: Error) {
    const { logger, lines } = capture();
    logger.error("read failed", { error });
    return { text: JSON.stringify(lines), error: lines[0]?.error as Record<string, unknown> };
  }

  it("Given a `ZodError` with a name as a record key, an unknown key, a value list and a custom message that holds a name, when it is logged, then the line has the issue codes and safe paths and none of those texts, in the message or the stack", () => {
    const { text, error } = logged(zodErrorOf(answer, unreadable));

    for (const code of ["invalid_type", "unrecognized_keys", "invalid_value", "custom"]) {
      expect(error.message).toContain(code);
    }
    for (const path of ["prices.*", "extra", "kind", "who", "job.fields.0.value"]) {
      expect(error.message).toContain(path);
    }
    expect(String(error.stack)).toMatch(/^\s*at /m);
    expect(text).not.toMatch(NAMES);
  });

  it("Given a `ZodError` as the cause of another error, when it is logged, then the same holds", () => {
    const cause = zodErrorOf(answer, unreadable);
    const middle = new Error("could not read the job", { cause });

    const { text, error } = logged(new Error("page failed", { cause: middle }));

    expect(error).toMatchObject({ message: "page failed", cause: { message: middle.message } });
    expect(text).toContain("prices.*");
    expect(text).toContain("unrecognized_keys");
    expect(text).not.toMatch(NAMES);
  });

  it("Given a `ZodError`, when it is logged, then the stack still names the file that parsed", () => {
    const { error } = logged(zodErrorOf(answer, unreadable));

    const stack = String(error.stack);
    expect(stack).toContain("logger.test.ts");
    // The issues are not in front of the lines that name the files.
    expect(stack).not.toContain('"code"');
  });

  it("Given a `ZodError` with more than 5 issues, when it is logged, then the line has at most 5", () => {
    const { error } = logged(zodErrorOf(z.array(z.string()), [1, 2, 3, 4, 5, 6, 7]));

    expect(String(error.message).match(/invalid_type/g)).toHaveLength(5);
  });

  it("Given two errors that are each other's cause, when one is logged, then the line is written", () => {
    const first = new Error("first");
    first.cause = new Error("second", { cause: first });

    const { error } = logged(first);

    expect(error).toMatchObject({ message: "first", cause: { message: "second" } });
  });
});
