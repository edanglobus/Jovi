import { describe, expect, it } from "vitest";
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
