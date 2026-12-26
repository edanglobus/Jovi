/** What staging and prod refuse to start without: real vendors, with made-up keys. */
export const realVendors = {
  EMAIL_PROVIDER: "resend",
  EMAIL_API_KEY: "re_madeupkey123",
  EMAIL_FROM: "Jovi <jobs@mail.example.com>",
  EMAIL_LINK_SECRET: "e".repeat(32),
  PUBLIC_API_URL: "https://api.example.com",
  SUPPORT_EMAIL: "support@example.com",
  PUSH_PROVIDER: "expo",
  EXPO_ACCESS_TOKEN: "made-up-expo-access-token",
  LEAKED_PASSWORDS_PROVIDER: "pwnedpasswords",
  GOOGLE_MAPS_API_KEY: "maps-key",
} as const;
