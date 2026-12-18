// Spec: agent-os/specs/2026-12-15-1600-upload-limits and 2026-12-15-2030-upload-retry-after (B223)
import { describe, expect, it } from "vitest";
import {
  finishAttachmentUpload,
  getAttachmentLink,
  listJobAttachments,
  startAttachmentUpload,
} from "../index";

const codes = (route: { errors?: readonly { status: number; code: string }[] }) =>
  (route.errors ?? []).map(({ status, code }) => `${status} ${code}`);

describe("files contract", () => {
  it("Given the contract, when startAttachmentUpload's errors are read, then 429 rate_limited and 429 too_many_pending_files are listed and the other files routes are unchanged", () => {
    const start = codes(startAttachmentUpload);
    const others = {
      finish: codes(finishAttachmentUpload),
      link: codes(getAttachmentLink),
      list: codes(listJobAttachments),
    };

    expect(start).toContain("429 rate_limited");
    expect(start).toContain("429 too_many_pending_files");
    expect(others).toEqual({
      finish: ["404 not_found", "409 file_missing"],
      link: ["404 not_found", "503 storage_unavailable"],
      list: ["400 validation_failed", "404 not_found"],
    });
  });

  it("Given the contract, when `startAttachmentUpload`'s 429 `rate_limited` is read, then its text names retries of one id and `Retry-After`, and the other files routes are unchanged", () => {
    const rateLimited = (startAttachmentUpload.errors ?? []).find(
      (error) => error.status === 429 && error.code === "rate_limited",
    );
    const others = {
      finish: codes(finishAttachmentUpload),
      link: codes(getAttachmentLink),
      list: codes(listJobAttachments),
    };

    expect(rateLimited?.when).toMatch(/retries of one file id/i);
    expect(rateLimited?.when).toContain("Retry-After");
    expect(others).toEqual({
      finish: ["404 not_found", "409 file_missing"],
      link: ["404 not_found", "503 storage_unavailable"],
      list: ["400 validation_failed", "404 not_found"],
    });
  });
});
