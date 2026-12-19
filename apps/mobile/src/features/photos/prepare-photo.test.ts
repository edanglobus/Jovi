// Spec: agent-os/specs/2026-12-15-1510-photo-shrink (B171: shrink, JPEG 0.7, kept by attachment id)
import { describe, expect, it } from "vitest";
import {
  APP1,
  fakePhotoDevice,
  hexSha256,
  jpegWithGps,
  markersOf,
  plainJpeg,
} from "./fake-photo-device";
import { type PhotoInput, preparePhoto } from "./prepare-photo";

const MB = 1024 * 1024;
// A JPEG whose image data is `mb` megabytes, so its size sits between the two limits.
const jpegOfMb = (mb: number) => {
  const head = plainJpeg().slice(0, -2);
  const bytes = new Uint8Array(head.length + mb * MB + 2);
  bytes.set(head);
  bytes.set([0xff, 0xd9], bytes.length - 2);
  return bytes;
};
const receiptOf = (input: PhotoInput): PhotoInput => ({ ...input, kind: "receipt" });
const photoOf = (input: PhotoInput): PhotoInput => ({ ...input, kind: "photo" });

const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const PHOTO_ID = "0193b6a0-7c00-7000-8000-0000000000d1";

function picked(name: string, width: number, height: number) {
  const device = fakePhotoDevice(ANN);
  const sourceUri = `file:///picker/${name}`;
  device.files.set(sourceUri, plainJpeg());
  const input: PhotoInput = { attachmentId: PHOTO_ID, kind: "photo", sourceUri, width, height };
  return { device, input };
}

describe("shrink", () => {
  it("Given a 4032 x 3024 photo, when it is prepared, then it is shrunk to 1600 x 1200 as JPEG with quality 0.7", async () => {
    const { device, input } = picked("IMG_0001.jpg", 4032, 3024);

    const result = await preparePhoto(input, device);

    expect(device.shrinks).toEqual([
      { uri: input.sourceUri, size: { width: 1600, height: 1200 }, quality: 0.7 },
    ]);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value).toMatchObject({ mimeType: "image/jpeg", width: 1600, height: 1200 });
  });

  it("Given a 3024 x 4032 photo, when it is prepared, then it is shrunk to 1200 x 1600", async () => {
    const { device, input } = picked("IMG_0002.jpg", 3024, 4032);

    const result = await preparePhoto(input, device);

    expect(device.shrinks.map((s) => s.size)).toEqual([{ width: 1200, height: 1600 }]);
    expect(result.ok && result.value).toMatchObject({ width: 1200, height: 1600 });
  });

  it("Given a 1200 x 900 photo, when it is prepared, then it keeps 1200 x 900 and is still saved again as JPEG", async () => {
    const { device, input } = picked("small.jpg", 1200, 900);

    const result = await preparePhoto(input, device);

    expect(device.shrinks).toEqual([
      { uri: input.sourceUri, size: { width: 1200, height: 900 }, quality: 0.7 },
    ]);
    expect(result.ok && result.value).toMatchObject({
      mimeType: "image/jpeg",
      width: 1200,
      height: 900,
    });
  });

  it.each([
    ["HEIC", "IMG_0003.heic"],
    ["PNG", "screen.png"],
  ])(
    "Given a HEIC or PNG photo, when it is prepared, then the kept file is `image/jpeg` (%s)",
    async (_, name) => {
      const { device, input } = picked(name, 4032, 3024);

      const result = await preparePhoto(input, device);

      expect(result.ok).toBe(true);
      if (!result.ok) return;
      expect(result.value.mimeType).toBe("image/jpeg");
      expect(device.shrinks).toHaveLength(1);
    },
  );

  it("Given a prepared photo, when it is kept, then its `sha256` is the hex hash of the kept bytes and `sizeBytes` is their length", async () => {
    const { device, input } = picked("IMG_0004.jpg", 4032, 3024);

    const result = await preparePhoto(input, device);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const kept = device.files.get(result.value.uri);
    expect(kept).toBeDefined();
    if (!kept) return;
    expect(result.value.sha256).toBe(hexSha256(kept));
    expect(result.value.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(result.value.sizeBytes).toBe(kept.length);
  });

  it("Given a prepared photo, when it is kept, then it is in the person's photo folder named by its attachment id and the shrinker's cache file is removed", async () => {
    const { device, input } = picked("IMG_0005.jpg", 4032, 3024);

    const result = await preparePhoto(input, device);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(device.kept).toHaveLength(1);
    expect(device.kept[0]?.name.startsWith(PHOTO_ID)).toBe(true);
    expect(result.value.uri).toBe(device.kept[0]?.uri);
    expect(result.value.uri.startsWith(`file:///document/photos/${ANN}/${PHOTO_ID}`)).toBe(true);
    const cacheFiles = [...device.files.keys()].filter((uri) => uri.startsWith("file:///cache/"));
    expect(cacheFiles).toEqual([]);
    expect(device.removed.some((uri) => uri.startsWith("file:///cache/"))).toBe(true);
    expect(device.files.has(input.sourceUri)).toBe(true);
  });
});

describe("metadata removed", () => {
  it("Given the shrinker hands back a JPEG that still has EXIF, when the photo is prepared, then the kept file has no EXIF", async () => {
    const { device, input } = picked("geotagged.jpg", 4032, 3024);
    device.shrunkBytes = jpegWithGps();

    const result = await preparePhoto(input, device);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const kept = device.files.get(result.value.uri) ?? new Uint8Array();
    expect(markersOf(kept)).not.toContain(APP1);
    expect(String.fromCharCode(...kept)).not.toContain("GPS");
    expect(result.value.sha256).toBe(hexSha256(kept));
  });
});

describe("size per kind", () => {
  it("Given a 4032 x 3024 receipt photo, when it is prepared, then it is shrunk to 2400 x 1800 as JPEG with quality 0.8", async () => {
    const { device, input } = picked("receipt-1.jpg", 4032, 3024);

    const result = await preparePhoto(receiptOf(input), device);

    expect(device.shrinks).toEqual([
      { uri: input.sourceUri, size: { width: 2400, height: 1800 }, quality: 0.8 },
    ]);
    expect(result.ok && result.value).toMatchObject({
      mimeType: "image/jpeg",
      width: 2400,
      height: 1800,
    });
  });

  it("Given a 3024 x 4032 receipt photo, when it is prepared, then it is shrunk to 1800 x 2400", async () => {
    const { device, input } = picked("receipt-2.jpg", 3024, 4032);

    await preparePhoto(receiptOf(input), device);

    expect(device.shrinks.map((s) => s.size)).toEqual([{ width: 1800, height: 2400 }]);
  });

  it("Given a 4032 x 3024 job photo, when it is prepared, then it is still shrunk to 1600 x 1200 with quality 0.7", async () => {
    const { device, input } = picked("job-1.jpg", 4032, 3024);

    await preparePhoto(photoOf(input), device);

    expect(device.shrinks).toEqual([
      { uri: input.sourceUri, size: { width: 1600, height: 1200 }, quality: 0.7 },
    ]);
  });

  it("Given a 2000 x 1500 receipt photo, when it is prepared, then it keeps 2000 x 1500 and is still saved again as JPEG", async () => {
    const { device, input } = picked("receipt-3.jpg", 2000, 1500);

    const result = await preparePhoto(receiptOf(input), device);

    expect(device.shrinks).toEqual([
      { uri: input.sourceUri, size: { width: 2000, height: 1500 }, quality: 0.8 },
    ]);
    expect(result.ok && result.value).toMatchObject({
      mimeType: "image/jpeg",
      width: 2000,
      height: 1500,
    });
  });
});

describe("receipt metadata removed", () => {
  it("Given the shrinker hands back a receipt JPEG that still has EXIF with GPS, when it is prepared, then the kept file has no EXIF", async () => {
    const { device, input } = picked("receipt-gps.jpg", 4032, 3024);
    device.shrunkBytes = jpegWithGps();

    const result = await preparePhoto(receiptOf(input), device);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const kept = device.files.get(result.value.uri) ?? new Uint8Array();
    expect(markersOf(kept)).not.toContain(APP1);
    expect(String.fromCharCode(...kept)).not.toContain("GPS");
  });
});

describe("limits per kind", () => {
  it("Given a prepared receipt photo of 6 MB (over `job-media`, under `receipts`), when it is checked, then it is kept", async () => {
    const { device, input } = picked("receipt-6mb.jpg", 4032, 3024);
    device.shrunkBytes = jpegOfMb(6);

    const result = await preparePhoto(receiptOf(input), device);

    expect(result.ok).toBe(true);
    expect(device.kept).toHaveLength(1);
  });

  it("Given a prepared receipt photo over the `receipts` limit, when it is checked, then the answer is `photo_too_big` and nothing is kept", async () => {
    const { device, input } = picked("receipt-huge.jpg", 4032, 3024);
    device.shrunkBytes = jpegOfMb(10);

    const result = await preparePhoto(receiptOf(input), device);

    expect(!result.ok && result.error.code).toBe("photo_too_big");
    expect(device.kept).toEqual([]);
  });

  it("Given a prepared job photo of 6 MB, when it is checked, then the answer is still `photo_too_big`", async () => {
    const { device, input } = picked("job-6mb.jpg", 4032, 3024);
    device.shrunkBytes = jpegOfMb(6);

    const result = await preparePhoto(photoOf(input), device);

    expect(!result.ok && result.error.code).toBe("photo_too_big");
    expect(device.kept).toEqual([]);
  });
});
