import { afterEach, describe, expect, it, vi } from "vitest";
import { createLogger } from "./logger";

describe("logger", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("writes one JSON line with severity and fields", () => {
    const write = vi.spyOn(process.stdout, "write").mockReturnValue(true);

    createLogger("info").info("job closed", { jobId: "j1" });

    expect(JSON.parse(String(write.mock.calls[0]?.[0]))).toEqual({
      severity: "INFO",
      message: "job closed",
      jobId: "j1",
    });
  });

  it("skips messages below the minimum level", () => {
    const write = vi.spyOn(process.stdout, "write").mockReturnValue(true);

    createLogger("warn").info("not shown");

    expect(write).not.toHaveBeenCalled();
  });

  it("maps each level to its severity", () => {
    const write = vi.spyOn(process.stdout, "write").mockReturnValue(true);
    const logger = createLogger("debug");

    logger.debug("a");
    logger.warn("b");
    logger.error("c");

    const severities = write.mock.calls.map((call) => JSON.parse(String(call[0])).severity);
    expect(severities).toEqual(["DEBUG", "WARN", "ERROR"]);
  });
});
