// Spec: agent-os/specs/2026-12-15-1510-photo-shrink (B171: only the person's own kept photos are
// sent or deleted)
import { describe, expect, it } from "vitest";
import { isKeptPhotoUri, keptPhotoUri, nameFromOldUri } from "./kept-folder";

const FOLDER = "file:///document/photos/ann/";
const ID = "0193b6a0-7c00-7000-8000-0000000000d1";

describe("kept folder", () => {
  it("Given a kept photo in the person's folder, when it is checked, then it is kept", () => {
    expect(isKeptPhotoUri(`${FOLDER}${ID}.jpg`, FOLDER)).toBe(true);
    expect(isKeptPhotoUri(`${FOLDER}${ID}.jpg`, FOLDER.slice(0, -1))).toBe(true);
  });

  it.each([
    ["another person's folder", `file:///document/photos/olive/${ID}.jpg`],
    ["a folder that starts the same", `file:///document/photos/anna/${ID}.jpg`],
    ["the picker's file", "file:///picker/IMG_0001.jpg"],
    ["a file under a sub folder", `${FOLDER}deep/${ID}.jpg`],
    ["a step up the tree", `${FOLDER}..%2F..%2Fsecret.jpg`],
    ["a plain step up", `${FOLDER}../olive/${ID}.jpg`],
    ["the folder itself", FOLDER],
    ["another kind of file", `${FOLDER}${ID}.png`],
  ])("Given %s, when it is checked, then it is not kept", (_, uri) => {
    expect(isKeptPhotoUri(uri, FOLDER)).toBe(false);
  });
});

describe("kept name", () => {
  it("Given a kept photo's file name, when its uri is built, then it is in the person's folder now", () => {
    expect(keptPhotoUri(`${ID}.jpg`, FOLDER)).toBe(`${FOLDER}${ID}.jpg`);
    expect(keptPhotoUri(`${ID}.jpg`, FOLDER.slice(0, -1))).toBe(`${FOLDER}${ID}.jpg`);
  });

  it.each([
    ["a step up", `../olive/${ID}.jpg`],
    ["a sub folder", `deep/${ID}.jpg`],
    ["a whole uri", `file:///document/photos/olive/${ID}.jpg`],
    ["another kind of file", `${ID}.png`],
    ["no name", ""],
  ])("Given %s, when its uri is built, then there is none", (_, name) => {
    expect(keptPhotoUri(name, FOLDER)).toBeNull();
  });

  it("Given an old entry's whole uri (an older app path), when it is read, then only its own `<id>.jpg` name is kept", () => {
    expect(nameFromOldUri(`file:///var/old-app/Documents/photos/ann/${ID}.jpg`, ID)).toBe(
      `${ID}.jpg`,
    );
    expect(nameFromOldUri("file:///var/old-app/Documents/photos/ann/other.jpg", ID)).toBeNull();
    expect(nameFromOldUri(`file:///var/old-app/${ID}.jpg/../secret.jpg`, ID)).toBeNull();
  });
});
