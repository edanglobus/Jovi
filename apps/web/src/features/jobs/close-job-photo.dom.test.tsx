// Spec: agent-os/specs/2026-12-23-0016-web-close-job (B321): the photo of the finished work.
// Assumed: the photo is read with `createImageBitmap`, drawn on a `<canvas>` (`toBlob`), hashed with
// `crypto.subtle`, and PUT with `fetch`. happy-dom has no canvas, so those are fakes here.
import { startAttachmentUpload } from "@jovi/shared";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  backLink,
  CLOSER,
  closeAnswers,
  closeButton,
  closed,
  field,
  fill,
  inPanel,
  isOff,
  ME,
  omar,
  openJob,
  panel,
  pick,
  rowButton,
  startClose,
  uploadFinished,
  uploadStarted,
} from "../../../test/close-job.fake";
import {
  A,
  api,
  auth,
  detailsOf,
  dialog,
  failed,
  host,
  open,
  page,
  press,
  sentTo,
  setUp,
  tearDown,
  wait,
  words,
} from "../../../test/jobs-page.fake";
import { JobsPage } from ".";

const session = vi.hoisted(() => ({ run: 1 }));
vi.mock("../../api", async () => (await import("../../../test/jobs-page.fake")).fakeApi);
vi.mock("../auth", async () => ({
  ...(await import("../../../test/jobs-page.fake")).fakeAuth,
  getWebAuth: () => ({
    sessionRun: {
      current: () => session.run,
      subscribe: () => () => undefined,
      onEnd: () => () => undefined,
    },
  }),
}));

// Taken before fake timers: hashing and blob reads finish on real turns of the loop.
const realWait = globalThis.setTimeout;
const ROW = /^Photo of the finished work$/;
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
let drawn: { width: number; height: number; type?: string; quality?: unknown }[];
let puts: { url: string; method: string | undefined; body: unknown }[];
let order: string[];
let putStatus: () => number;
let putBody: string | null;

beforeEach(async () => {
  setUp();
  session.run = 1;
  auth.businesses = { [A]: CLOSER };
  closeAnswers();
  drawn = [];
  puts = [];
  order = [];
  putStatus = () => 200;
  putBody = null;
  for (const id of ["startAttachmentUpload", "finishAttachmentUpload", "closeJob"]) {
    record(id);
  }
  vi.stubGlobal("createImageBitmap", async (file: File) => {
    if (file.type === "image/heic") throw new Error("can't decode");
    return { width: 4000, height: 3000, close: () => undefined };
  });
  vi.stubGlobal("fetch", async (url: unknown, init?: RequestInit) => {
    order.push("PUT");
    puts.push({ url: String(url), method: init?.method, body: init?.body });
    return new Response(putBody, { status: putStatus() });
  });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
    drawImage: () => undefined,
    fillRect: () => undefined,
  } as never);
  vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation(function (
    this: HTMLCanvasElement,
    done,
    type,
    quality,
  ) {
    drawn.push({ width: this.width, height: this.height, ...(type && { type }), quality });
    done(new Blob([JPEG], { type: type ?? "image/png" }));
  });
  await open(<p />);
});
afterEach(() => {
  tearDown();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** Notes each call's turn, keeping the answer a test set. */
function record(id: string) {
  const answer = api.answers[id];
  api.answers[id] = (input) => {
    order.push(id);
    return answer?.(input);
  };
}

async function settlePhoto() {
  // Until nothing is on its way, however busy the machine is (4 s at most).
  const busy = () => /Getting the photo ready|Closing the job/.test(panel());
  for (let i = 0; i < 10 || (busy() && i < 800); i += 1) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5);
      await new Promise((resolve) => realWait(resolve, 5));
    });
  }
}

async function filled(parts: Parameters<typeof omar>[0] = {}) {
  const row = await openJob(<JobsPage />, omar(parts));
  await startClose();
  await pick("Cash");
  await wait(400);
  return row;
}

async function choose(name = "IMG_4000.jpg", type = "image/jpeg") {
  await press(rowButton(ROW, "Add") ?? rowButton(ROW, "Change"));
  const input = dialog()?.querySelector<HTMLInputElement>('input[type="file"]');
  if (!input) throw new Error("No file input");
  const file = new File(["raw bytes with EXIF GPS"], name, { type });
  Object.defineProperty(input, "files", { value: [file], configurable: true });
  act(() => {
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await settlePhoto();
  return { file, input };
}

async function send() {
  await press(closeButton());
  await settlePhoto();
}

describe("photo", () => {
  it("Given a photo is picked, then its name row shows it with Change and Remove, and nothing is uploaded yet", async () => {
    await filled();

    const { input } = await choose("door.jpg");

    expect(input.accept).toBe("image/*");
    expect(panel()).toContain("door.jpg");
    expect(rowButton(ROW, "Change")).toBeDefined();
    expect(rowButton(ROW, "Remove")).toBeDefined();
    expect([sentTo("startAttachmentUpload").length, puts.length]).toEqual([0, 0]);
  });

  it("Given a photo, when the job is closed, then start, PUT and finish run before `closeJob`", async () => {
    await filled();
    await choose();

    await send();

    expect(order).toEqual(["startAttachmentUpload", "PUT", "finishAttachmentUpload", "closeJob"]);
    expect(puts[0]).toMatchObject({
      url: "https://storage.example.invalid/upload/a",
      method: "PUT",
    });
    const body = sentTo("startAttachmentUpload")[0]?.input.body;
    expect(startAttachmentUpload.body.safeParse(body).success).toBe(true);
    expect(body).toMatchObject({ businessId: A, kind: "photo", mimeType: "image/jpeg" });
  });

  it("Given a 4000 px photo, then what is sent is a JPEG of 1600 px on its long edge with no EXIF, never the picked file", async () => {
    await filled();
    const { file } = await choose();

    await send();

    const sent = puts[0]?.body as Blob;
    expect(drawn).toEqual([{ width: 1600, height: 1200, type: "image/jpeg", quality: 0.7 }]);
    expect(sent).not.toBe(file);
    expect(new Uint8Array(await new Response(sent).arrayBuffer())).toEqual(JPEG);
    const digest = await crypto.subtle.digest("SHA-256", JPEG);
    const sha256 = [...new Uint8Array(digest)]
      .map((byte) => byte.toString(16).padStart(2, "0"))
      .join("");
    expect(sentTo("startAttachmentUpload")[0]?.input.body).toMatchObject({
      sizeBytes: JPEG.length,
      sha256,
    });
  });

  it("Given the upload fails, then `closeJob` is not sent and the form says so; after Remove, the job closes with no photo", async () => {
    putStatus = () => 500;
    await filled();
    await choose();

    await send();
    const after = {
      closes: sentTo("closeJob").length,
      alert: dialog()?.querySelector('[role="alert"]'),
    };
    await press(rowButton(ROW, "Remove"));
    api.sent.length = 0;
    await send();

    expect(after.closes).toBe(0);
    expect(after.alert?.textContent).toMatch(/photo/i);
    expect(sentTo("closeJob")).toHaveLength(1);
    expect(sentTo("startAttachmentUpload")).toEqual([]);
    expect(puts).toHaveLength(1);
  });

  it("Given the photo was finished and the close failed, when it is tried again, then the photo is not sent again", async () => {
    api.answers.closeJob = () => failed("service_unavailable");
    await filled();
    await choose();
    await send();

    const removable = rowButton(ROW, "Remove");
    await press(inPanel("Try again"));
    await settlePhoto();

    // No route takes it off the job again: it can only be changed.
    expect(removable).toBeUndefined();
    expect(sentTo("closeJob")).toHaveLength(2);
    expect(sentTo("startAttachmentUpload")).toHaveLength(1);
    expect(sentTo("finishAttachmentUpload")).toHaveLength(1);
    expect(puts).toHaveLength(1);
  });

  it("Given a picked photo, when Back is pressed and the form opens again, then the photo is still there and is sent", async () => {
    await filled();
    await choose("door.jpg");

    await press(backLink());
    await startClose();
    const kept = panel();
    await send();

    expect(kept).toContain("door.jpg");
    expect(puts).toHaveLength(1);
    expect(sentTo("closeJob")).toHaveLength(1);
  });

  it.each([
    ["no answer", "service_unavailable"],
    ["a 5xx", "internal_error"],
  ])(
    "Given the finish gets %s, then the form says the photo may already be saved and the job isn't closed, and Try again finishes the same photo",
    async (_answer, code) => {
      api.answers.finishAttachmentUpload = () => failed(code);
      await filled();
      await choose();
      await send();
      const said = panel();
      const closes = sentTo("closeJob").length;
      api.answers.startAttachmentUpload = () => failed("attachment_id_taken");
      api.answers.finishAttachmentUpload = uploadFinished;

      await press(inPanel("Try again"));
      await settlePhoto();

      expect(said).toContain("The photo may already be saved");
      expect(said).toContain("the job isn't closed");
      expect(closes).toBe(0);
      expect(sentTo("closeJob")).toHaveLength(1);
    },
  );

  it("Given the panel was closed and the finish gets no answer, then the page says the photo may already be saved", async () => {
    let answer: (value: unknown) => void = () => undefined;
    api.answers.finishAttachmentUpload = () => new Promise((resolve) => (answer = resolve));
    await filled();
    await choose();
    await press(closeButton());
    for (let i = 0; i < 800 && sentTo("finishAttachmentUpload").length === 0; i += 1) {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(5);
        await new Promise((resolve) => realWait(resolve, 5));
      });
    }
    await press(inPanel("Close"));

    answer(failed("service_unavailable"));
    await wait(50);

    expect(host.querySelector('[role="alert"]')?.textContent).toContain(
      "The photo may already be saved, but the job isn't closed.",
    );
  });

  it("Given a file the browser can't read, then the form says to pick a JPG or PNG", async () => {
    await filled();

    await choose("IMG_1.heic", "image/heic");

    expect(panel()).toContain("This photo can't be read. Pick a JPG or PNG.");
    expect(sentTo("startAttachmentUpload")).toEqual([]);
  });

  it("Given the person logs out during the PUT, then neither finish nor `closeJob` is sent", async () => {
    putStatus = () => {
      session.run += 1;
      return 200;
    };
    await filled();
    await choose();

    await send();

    expect(puts).toHaveLength(1);
    expect(sentTo("finishAttachmentUpload")).toEqual([]);
    expect(sentTo("closeJob")).toEqual([]);
  });
});

// Spec: agent-os/specs/2026-12-23-2335-photo-upload-try-again (B500).
describe("photo: try again after a lost answer", () => {
  it("Given Storage answers a Duplicate to the PUT, when the job is closed with a photo, then finish and `closeJob` are sent", async () => {
    putStatus = () => 400;
    putBody = JSON.stringify({ statusCode: "409", error: "Duplicate" });
    await filled();
    await choose();

    await send();

    expect(order).toEqual(["startAttachmentUpload", "PUT", "finishAttachmentUpload", "closeJob"]);
  });

  it("Given the PUT got no answer, when Try again is pressed and start answers `attachment_id_taken`, then the same photo is finished with no second PUT and the job closes", async () => {
    putStatus = () => {
      throw new TypeError("Failed to fetch");
    };
    await filled();
    await choose();
    await send();
    const closesBefore = sentTo("closeJob").length;
    api.answers.startAttachmentUpload = () => failed("attachment_id_taken");
    record("startAttachmentUpload");
    order.length = 0;

    await press(inPanel("Try again"));
    await settlePhoto();

    expect(closesBefore).toBe(0);
    expect(order).toEqual(["startAttachmentUpload", "finishAttachmentUpload", "closeJob"]);
    expect(puts).toHaveLength(1);
    const [first, second] = sentTo("startAttachmentUpload");
    expect(second?.input.body).toEqual(first?.input.body);
  });

  it.each([
    ["an expired link", JSON.stringify({ statusCode: "400", error: "InvalidJWT" })],
    ["an empty body", ""],
    ["a body that is not JSON", "<html>"],
  ])(
    "Given any other 400 to the PUT (%s), then the form says the photo failed and `closeJob` is not sent",
    async (_name, body) => {
      putStatus = () => 400;
      putBody = body;
      await filled();
      await choose();

      await send();

      expect(dialog()?.querySelector('[role="alert"]')?.textContent).toMatch(/photo/i);
      expect(sentTo("finishAttachmentUpload")).toEqual([]);
      expect(sentTo("closeJob")).toEqual([]);
    },
  );
});

// Spec: agent-os/specs/2026-12-26-1140-upload-time-limits (B696).
describe("photo: an upload that takes too long", () => {
  /** Holds the PUT open. Answers its signal, and how to let the file land. */
  function holdPut() {
    const held = { signal: undefined as AbortSignal | undefined, land: () => undefined as void };
    vi.stubGlobal("fetch", (_url: unknown, init?: RequestInit) => {
      order.push("PUT");
      held.signal = init?.signal ?? undefined;
      return new Promise<Response>((done) => {
        held.land = () => done(new Response(null, { status: 200 }));
      });
    });
    return held;
  }
  const alert = () => dialog()?.querySelector('[role="alert"]')?.textContent ?? "";

  it("Given a photo whose upload never ends, when its limit is over, then the web says it wasn't sent, the button is on again and the request is stopped", async () => {
    const held = holdPut();
    await filled();
    await choose();

    await press(closeButton());
    await wait(34_000);
    expect(order).toEqual(["startAttachmentUpload", "PUT"]);
    expect(alert()).toBe("");
    expect(held.signal?.aborted).toBe(false);
    await wait(2000);

    expect(alert()).toContain("Couldn't send the photo");
    expect(alert()).toContain("The job isn't closed.");
    expect(inPanel("Try again")?.disabled).toBe(false);
    expect(held.signal?.aborted).toBe(true);
    expect(order).toEqual(["startAttachmentUpload", "PUT"]);
  });

  it("Given a slow upload that ends just inside its limit, when it lands, then the photo is saved and the job closes", async () => {
    const held = holdPut();
    await filled();
    await choose();

    await press(closeButton());
    await wait(34_000);
    held.land();
    await settlePhoto();

    expect(order).toEqual(["startAttachmentUpload", "PUT", "finishAttachmentUpload", "closeJob"]);
  });

  it("Given a close photo that timed out, when it is sent again and Storage has it already, then the job closes with it", async () => {
    holdPut();
    await filled();
    await choose();
    await press(closeButton());
    await wait(36_000);
    vi.stubGlobal("fetch", async () => {
      order.push("PUT");
      return new Response(JSON.stringify({ statusCode: "409", error: "Duplicate" }), {
        status: 400,
      });
    });
    order.length = 0;

    await press(inPanel("Try again"));
    await settlePhoto();

    expect(order).toEqual(["startAttachmentUpload", "PUT", "finishAttachmentUpload", "closeJob"]);
  });
});

// Spec: agent-os/specs/2026-12-24-1100-web-no-business (B566).
describe("photo: refused", () => {
  it.each(["permission_denied", "no_business"])(
    "Given a close's photo gets %s, then there is no Try again and the jobs are read again",
    async (code) => {
      api.answers.startAttachmentUpload = () => failed(code);
      await filled();
      await choose();
      const before = [api.asked.length, sentTo("getJobDetail").length];

      await send();

      const after = [api.asked.length, sentTo("getJobDetail").length];
      expect(panel()).toContain("Couldn't send the photo");
      expect(panel()).toContain("You can't add photos to this job.");
      expect(inPanel("Try again")).toBeUndefined();
      expect(sentTo("closeJob")).toEqual([]);
      expect(after.map((count, at) => count > (before[at] ?? 0))).toEqual([true, true]);
    },
  );
});

// Spec: agent-os/specs/2026-12-25-2001-close-photo-tech-and-long-filter (B648).
describe("photo: whose job it was", () => {
  const MIKE = { techId: "0193b6a0-7c00-7000-8000-0000000000b7", techName: "Mike" };
  const CHANGED = "This job changed. Nothing was saved from here.";
  const techIdsOf = (route: string) =>
    sentTo(route).map(({ input }) => (input.body as { techId?: string }).techId);
  /** The web still shows Dani; from this answer on the job reads as Mike's. */
  const refusedForMike = (row: ReturnType<typeof omar>) => {
    const now = { ...row, ...MIKE };
    api.table = () => page([now]);
    api.answers.getJobDetail = detailsOf([now]);
    return failed("job_tech_changed");
  };
  const refusedPhoto = async () => {
    const row = await filled();
    await fill("Customer paid", "150.25");
    await choose("door.jpg");
    api.answers.startAttachmentUpload = () => refusedForMike(row);
    const reads = sentTo("getJobDetail").length;
    await send();
    return { reads };
  };
  const openAgainAndSend = async () => {
    await press(backLink());
    await startClose();
    await pick("Cash");
    await wait(400);
    await send();
  };

  it("Given a close form opened on Dani's job with a photo, when the job is closed, then the photo's start and `closeJob` both have Dani's id as `techId`", async () => {
    const row = await filled();
    await choose();

    await send();

    expect(row.techId).toEqual(expect.any(String));
    expect(techIdsOf("closeJob")).toEqual([row.techId]);
    expect(techIdsOf("startAttachmentUpload")).toEqual([row.techId]);
  });

  it("Given Olive's own job, when she closes it with a photo, then the photo's start has her id as `techId`", async () => {
    auth.userId = ME;
    await filled({ techId: ME, techName: "Olive" });
    await choose();

    await send();

    expect(techIdsOf("startAttachmentUpload")).toEqual([ME]);
  });

  it("Given the web still shows Dani, when the photo's start answers 409 `job_tech_changed`, then nothing is uploaded, `closeJob` is not sent and the job is read again", async () => {
    const { reads } = await refusedPhoto();

    expect(sentTo("startAttachmentUpload")).toHaveLength(1);
    expect(puts).toEqual([]);
    expect(sentTo("finishAttachmentUpload")).toEqual([]);
    expect(sentTo("closeJob")).toEqual([]);
    expect(sentTo("getJobDetail").length).toBeGreaterThan(reads);
  });

  it('Given that answer, when the job reads as Mike\'s, then the form says the job changed and "Mike has this job now.", what was typed stays, the button is off and it does not say the photo failed', async () => {
    await refusedPhoto();

    expect(panel()).toContain(CHANGED);
    expect(panel()).toContain("Mike has this job now.");
    expect(field("Customer paid")?.value).toBe("150.25");
    expect(panel()).toContain("door.jpg");
    expect(isOff(closeButton())).toBe(true);
    expect(panel()).not.toContain("Couldn't send the photo");
  });

  it("Given that answer after the panel closed, then the page's banner names the job and says it changed", async () => {
    let answer: (value: unknown) => void = () => undefined;
    const row = await filled();
    await choose();
    api.answers.startAttachmentUpload = () => new Promise((resolve) => (answer = resolve));
    await press(closeButton());
    await press(inPanel("Close"));

    answer(refusedForMike(row));
    await wait(50);

    const banner = words(host.querySelector('[role="alert"]'));
    expect(banner).toContain(`${row.jobType.name} · #${row.number}`);
    expect(banner).toContain(CHANGED);
  });

  it("Given that answer, when the form is opened again for Mike and sent, then the same photo starts with Mike's id and the job closes", async () => {
    await refusedPhoto();
    api.answers.startAttachmentUpload = uploadStarted;

    await openAgainAndSend();

    const [first, second] = sentTo("startAttachmentUpload").map(({ input }) => input.body);
    expect(second).toEqual({ ...first, techId: MIKE.techId });
    expect(puts).toHaveLength(1);
    expect(techIdsOf("closeJob")).toEqual([MIKE.techId]);
    expect(panel()).toContain("Job closed");
  });

  it("Given a photo that had landed (`attachment_id_taken`), when `closeJob` answers 409 `job_tech_changed`, then the form says the job changed and the photo is not sent again", async () => {
    const row = await filled();
    await choose();
    api.answers.startAttachmentUpload = () => failed("attachment_id_taken");
    api.answers.closeJob = () => refusedForMike(row);

    await send();
    const said = panel();
    api.answers.closeJob = closed;
    await openAgainAndSend();

    expect(said).toContain(CHANGED);
    expect(said).toContain("Mike has this job now.");
    expect(sentTo("startAttachmentUpload")).toHaveLength(1);
    expect(puts).toEqual([]);
    expect(techIdsOf("closeJob")).toEqual([row.techId, MIKE.techId]);
  });
});
