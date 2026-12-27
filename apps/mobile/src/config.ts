// The app's config, read once at startup (standards/global/config.md). Nothing else reads
// process.env. Expo inlines only EXPO_PUBLIC_* names written out in full, so each is listed.
import { parseAppConfig } from "@jovi/shared";

export const config = parseAppConfig({
  EXPO_PUBLIC_APP_ENV: process.env.EXPO_PUBLIC_APP_ENV,
  EXPO_PUBLIC_API_URL: process.env.EXPO_PUBLIC_API_URL,
  EXPO_PUBLIC_SUPABASE_URL: process.env.EXPO_PUBLIC_SUPABASE_URL,
  EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  // Password login is on in the phone app unless set to "off" (B44); empty counts as unset (`||`,
  // not `??`). The shared default stays off so the web doesn't change with it.
  EXPO_PUBLIC_EMAIL_LOGIN: process.env.EXPO_PUBLIC_EMAIL_LOGIN || "on",
  EXPO_PUBLIC_WEB_STAY_LOGGED_IN: process.env.EXPO_PUBLIC_WEB_STAY_LOGGED_IN,
  EXPO_PUBLIC_SUPPORT_EMAIL: process.env.EXPO_PUBLIC_SUPPORT_EMAIL,
  EXPO_PUBLIC_SENTRY_DSN: process.env.EXPO_PUBLIC_SENTRY_DSN,
});
