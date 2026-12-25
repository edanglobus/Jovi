// app.json is the store app. This makes the test app of it, "Servlex Dev", so both fit on one phone (B630).
import type { ConfigContext, ExpoConfig } from "expo/config";

const DEV_ID = "app.jovi.mobile.dev";

export default ({ config }: ConfigContext): ExpoConfig => {
  const app = config as ExpoConfig;
  // Not set is dev: a forgotten variable must never make the store app.
  const variant = process.env.APP_VARIANT || "dev";
  if (variant === "store") return app;
  if (variant !== "dev") throw new Error("APP_VARIANT must be one of: dev, store");
  return {
    ...app,
    name: `${app.name} Dev`,
    icon: "./assets/icon-dev.png",
    ios: { ...app.ios, bundleIdentifier: DEV_ID },
    android: {
      ...app.android,
      package: DEV_ID,
      adaptiveIcon: {
        ...app.android?.adaptiveIcon,
        backgroundColor: "#1C2430",
        foregroundImage: "./assets/android-icon-foreground-dev.png",
        backgroundImage: "./assets/android-icon-background-dev.png",
      },
    },
  };
};
