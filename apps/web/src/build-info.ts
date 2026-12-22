// What this web build is (B328): facts of the build, the same in every environment, so not config.
import { version } from "../package.json";

/** The commit from vite.config.ts; there is none in tests. */
declare const __BUILD_COMMIT__: string | undefined;

export const appBuild = (): { version: string; commit: string | null } => ({
  version,
  commit: (typeof __BUILD_COMMIT__ === "string" && __BUILD_COMMIT__.slice(0, 7)) || null,
});
