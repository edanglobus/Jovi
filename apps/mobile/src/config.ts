// The app's config, read once at startup (standards/global/config.md). Nothing else reads
// process.env. Expo inlines only EXPO_PUBLIC_* names written out in full, so each is listed.
import { parseAppConfig } from "@jovi/shared";

export const config = parseAppConfig({
  EXPO_PUBLIC_APP_ENV: process.env.EXPO_PUBLIC_APP_ENV,
  EXPO_PUBLIC_API_URL: process.env.EXPO_PUBLIC_API_URL,
  EXPO_PUBLIC_SUPABASE_URL: process.env.EXPO_PUBLIC_SUPABASE_URL,
  EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  EXPO_PUBLIC_EMAIL_LOGIN: process.env.EXPO_PUBLIC_EMAIL_LOGIN,
  EXPO_PUBLIC_WEB_STAY_LOGGED_IN: process.env.EXPO_PUBLIC_WEB_STAY_LOGGED_IN,
});
