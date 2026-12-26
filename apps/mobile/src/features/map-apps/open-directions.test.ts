// Spec: agent-os/specs/2026-12-26-1930-job-page-actions (B771), "Pick a map app, phone".
import { Linking, Platform } from "react-native";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { canCopy, copyText } from "../copy-details";
import { openDirections } from "./open-directions";

const show = vi.hoisted(() =>
  vi.fn((_ask: { options: string[] }, _pick: (index: number) => void) => undefined),
);

vi.mock("react-native", () => ({
  ActionSheetIOS: { showActionSheetWithOptions: show },
  Linking: { openURL: vi.fn(), canOpenURL: vi.fn() },
  Platform: { OS: "ios" },
}));
vi.mock("../copy-details", () => ({ canCopy: vi.fn(), copyText: vi.fn() }));

const ADDRESS = "12 Oak St";
const openUrl = vi.mocked(Linking.openURL);
const asked = () => show.mock.calls[0]?.[0].options;
/** Presses the choice with these words. */
const pick = (label: string) => show.mock.calls[0]?.[1](asked()?.indexOf(label) ?? -1);

beforeEach(() => {
  Platform.OS = "ios";
  openUrl.mockResolvedValue(undefined);
  vi.mocked(Linking.canOpenURL).mockResolvedValue(true);
  vi.mocked(canCopy).mockReturnValue(true);
});
afterEach(() => void vi.resetAllMocks());

describe("on an iPhone", () => {
  it("Given an iPhone, when Directions is pressed, then it asks: Apple Maps, Google Maps, Waze when it is installed, Copy address, Cancel", async () => {
    await openDirections(ADDRESS, vi.fn());

    expect(asked()).toEqual(["Apple Maps", "Google Maps", "Waze", "Copy address", "Cancel"]);
    expect(show.mock.calls[0]?.[0]).toMatchObject({ title: ADDRESS, cancelButtonIndex: 4 });
    expect(openUrl).not.toHaveBeenCalled();
  });

  it.each([
    ["is not installed", async () => false],
    ["may not be asked about, in an older app", async () => Promise.reject(new Error("no scheme"))],
  ])("Given Waze %s, then it is not a choice", async (_why, canOpen) => {
    vi.mocked(Linking.canOpenURL).mockImplementation(canOpen);

    await openDirections(ADDRESS, vi.fn());

    expect(asked()).toEqual(["Apple Maps", "Google Maps", "Copy address", "Cancel"]);
  });

  it("Given an app built before the clipboard, then there is no Copy address", async () => {
    vi.mocked(canCopy).mockReturnValue(false);

    await openDirections(ADDRESS, vi.fn());

    expect(asked()).toEqual(["Apple Maps", "Google Maps", "Waze", "Cancel"]);
  });

  it.each([
    ["Apple Maps", "https://maps.apple.com/?daddr=12%20Oak%20St"],
    ["Google Maps", expect.stringMatching(/google\.com.*12%20Oak%20St/)],
    ["Waze", expect.stringMatching(/waze\.com.*12%20Oak%20St/)],
  ])("Given %s is picked, then that app opens with the address", async (label, url) => {
    await openDirections(ADDRESS, vi.fn());

    pick(label);

    expect(openUrl.mock.calls).toEqual([[url]]);
  });

  it("Given Cancel, then nothing opens; given Copy address, then the address is copied and nothing opens", async () => {
    await openDirections(ADDRESS, vi.fn());

    pick("Cancel");
    const copiedOnCancel = vi.mocked(copyText).mock.calls.length;
    pick("Copy address");

    expect(copiedOnCancel).toBe(0);
    expect(vi.mocked(copyText).mock.calls).toEqual([[ADDRESS]]);
    expect(openUrl).not.toHaveBeenCalled();
  });

  it("Given no app opens, then the page is told", async () => {
    const onFail = vi.fn();
    openUrl.mockRejectedValue(new Error("no app"));
    await openDirections(ADDRESS, onFail);

    pick("Google Maps");

    await vi.waitFor(() => expect(onFail).toHaveBeenCalledTimes(1));
  });
});

describe("on Android", () => {
  it("Given Android, then the phone's own question opens as before", async () => {
    Platform.OS = "android";

    await openDirections(ADDRESS, vi.fn());

    expect(show).not.toHaveBeenCalled();
    expect(openUrl.mock.calls).toEqual([[expect.stringMatching(/^geo:.*12%20Oak%20St/)]]);
  });
});
