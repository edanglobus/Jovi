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
});
