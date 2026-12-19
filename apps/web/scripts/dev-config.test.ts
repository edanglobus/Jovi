import { readFileSync } from "node:fs";
import { appConfigKeys } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { devConfig } from "./dev-config";

describe("dev server config from the root .env", () => {
  it("Given a .env with EXPO_PUBLIC_ values, then /config.json holds only those, with the API on the web's own origin", () => {
    expect(
      devConfig(
        {
          EXPO_PUBLIC_APP_ENV: "local",
          EXPO_PUBLIC_API_URL: "http://localhost:8080",
          EXPO_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
          SUPABASE_SECRET_KEY: "sb_secret_never",
        },
        "http://localhost:5173",
      ),
    ).toEqual({
      EXPO_PUBLIC_APP_ENV: "local",
      EXPO_PUBLIC_API_URL: "http://localhost:5173",
      EXPO_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
    });
  });

  it("Given no .env values, then the dev server falls back to public/config.json", () => {
    expect(devConfig({}, "http://localhost:5173")).toBeNull();
  });

  it("Given .env.example, then its EXPO_PUBLIC_ names are exactly the app config keys", () => {
    const example = readFileSync(new URL("../../../.env.example", import.meta.url), "utf8");
    const names = [...example.matchAll(/^(EXPO_PUBLIC_[A-Z_]+)=/gm)].map((match) => match[1]);
    expect(names.sort()).toEqual([...appConfigKeys].sort());
  });
});
