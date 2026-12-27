// Builds the Android app of the phone test (B392): a release build for the emulator's processor, that
// talks to the local stack over plain http. Android blocks that and the app has no exception, so one
// is written into the generated android/ folder, for 127.0.0.1 alone, and the folder is deleted after.
// EAS makes its own android/ from app.json: no build a person gets can have it.
// By hand: `pnpm e2e:phone:build`. Needs Java and the Android SDK (ANDROID_HOME).
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { apiUrl, authUrl, PUBLISHABLE_KEY } from "./local-stack.mjs";

const root = resolve(import.meta.dirname, "../..");
const app = join(root, "apps/mobile");
const android = join(app, "android");
export const apk = join(root, "scripts/e2e/build/phone.apk");

export const networkConfig = `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
  <base-config cleartextTrafficPermitted="false" />
  <domain-config cleartextTrafficPermitted="true">
    <domain includeSubdomains="false">127.0.0.1</domain>
  </domain-config>
</network-security-config>
`;

/** Android adds it to the app's main manifest. */
export const releaseManifest = `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
  <application android:networkSecurityConfig="@xml/phone_test_network" />
</manifest>
`;

/** Expo builds every EXPO_PUBLIC_ value into the app. */
export const withoutPublic = (env) =>
  Object.fromEntries(Object.entries(env).filter(([name]) => !name.startsWith("EXPO_PUBLIC_")));

function run(command, args, cwd) {
  const { status } = spawnSync(command, args, {
    cwd,
    stdio: "inherit",
    env: {
      // Only what is set here: never a developer's own .env or shell.
      ...withoutPublic(process.env),
      EXPO_NO_DOTENV: "1",
      EXPO_NO_TELEMETRY: "1",
      NODE_ENV: "production",
      APP_VARIANT: "dev",
      // Sentry's Android step (B860) fails a release build with no token.
      SENTRY_DISABLE_AUTO_UPLOAD: "true",
      EXPO_PUBLIC_APP_ENV: "local",
      EXPO_PUBLIC_API_URL: apiUrl,
      EXPO_PUBLIC_SUPABASE_URL: authUrl,
      EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: PUBLISHABLE_KEY,
    },
  });
  if (status !== 0) throw new Error(`${command} ${args[0]} failed`);
}

function write(path, text) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
}

function build() {
  // It could be someone's own work, and it is deleted below.
  if (existsSync(android)) throw new Error("apps/mobile/android is there: delete it first");
  try {
    run("pnpm", ["exec", "expo", "prebuild", "--platform", "android", "--no-install"], app);
    write(join(android, "app/src/release/AndroidManifest.xml"), releaseManifest);
    write(join(android, "app/src/release/res/xml/phone_test_network.xml"), networkConfig);
    const only64 = "-PreactNativeArchitectures=x86_64";
    run("./gradlew", [":app:assembleRelease", only64, "--no-daemon", "--console=plain"], android);
    mkdirSync(dirname(apk), { recursive: true });
    copyFileSync(join(android, "app/build/outputs/apk/release/app-release.apk"), apk);
  } finally {
    rmSync(android, { recursive: true, force: true });
  }
}

if (process.argv[1] === import.meta.filename) build();
