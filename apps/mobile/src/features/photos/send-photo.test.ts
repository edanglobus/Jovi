// Specs: agent-os/specs/2026-12-19-0215-receipt-photo-size (B237: start is asked with the photo's kind),
// agent-os/specs/2026-12-24-0640-saved-moves-own-id (B577: and with its `techId`)
import { describe, expect, it } from "vitest";
import { fakePhotoDevice, plainJpeg } from "./fake-photo-device";
import { type PhotoSenders, type StartPhotoBody, sendPhoto } from "./send-photo";

const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const ID = "0193b6a0-7c00-7000-8000-0000000000d1";

function setup() {
  const device = fakePhotoDevice(ANN);
  device.files.set(`file:///document/photos/${ANN}/${ID}.jpg`, plainJpeg());
  const starts: StartPhotoBody[] = [];
  const senders: PhotoSenders = {
    start: async (body) => {
      starts.push(body);
      return { ok: true, value: { attachmentId: ID, upload: { url: "https://signed.test/u" } } };
    },
    finish: async () => ({ ok: false, error: { code: "file_missing", message: "no file" } }),
  };
  return { device, starts, senders };
}

const base = {
  attachmentId: ID,
  businessId: "0193b6a0-7c00-7000-8000-00000000000a",
  jobId: "0193b6a0-7c00-7000-8000-0000000000c1",
  fileName: `${ID}.jpg`,
  mimeType: "image/jpeg",
  sizeBytes: 10,
  sha256: "0".repeat(64),
};

describe("send", () => {
  it("Given a kept receipt photo, when it is sent, then start is asked with kind `receipt`", async () => {
    const { device, starts, senders } = setup();

    await sendPhoto({ ...base, kind: "receipt" }, senders, device);

    expect(starts.map((s) => s.kind)).toEqual(["receipt"]);
  });

  it("Given a kept job photo from the action list, when it is sent, then start is asked with kind `photo`", async () => {
    const { device, starts, senders } = setup();

    await sendPhoto({ ...base, kind: "photo" }, senders, device);

    expect(starts.map((s) => s.kind)).toEqual(["photo"]);
  });

  it("Given a kept photo with a `techId`, when it is sent, then start is asked with that id", async () => {
    const { device, starts, senders } = setup();

    await sendPhoto({ ...base, kind: "photo", techId: ANN }, senders, device);

    expect(starts.map((s) => s.techId)).toEqual([ANN]);
  });

  it("Given start answers 409 `job_tech_changed`, when a photo is sent, then it failed with that code and nothing is uploaded", async () => {
    const { device, senders } = setup();
    const error = { code: "job_tech_changed", message: "no" };
    const refusing = {
      ...senders,
      start: async () => ({ ok: false as const, status: 409, error }),
    };

    const answer = await sendPhoto({ ...base, kind: "photo" }, refusing, device);

    expect(answer).toEqual({ kind: "failed", error });
    expect(device.puts).toEqual([]);
  });
});
