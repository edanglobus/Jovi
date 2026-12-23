// The app's one set of exported files (B489). Made at module load, which the root layout does at app
// start: what an earlier run left behind goes before anything can be exported.
import { sessionStore } from "../../auth";
import { createExportFiles } from "../share-device";

export const { shareDeviceNow } = createExportFiles(sessionStore);
