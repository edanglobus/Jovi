# References

- API routes and channels: spec `2026-12-22-1500-real-push`, `packages/shared/src/contract/messaging.ts`
  (`registerPushToken`, `removePushToken`, `pushTokenSchema`, `pushChannels`)
- Permission port, explainer, banner: `apps/mobile/src/features/notifications/permission.ts`,
  `hooks/use-phone-permission.ts`, `screens/PermissionExplainerScreen.tsx`
- Lazy native module adapter to copy: `apps/mobile/src/features/photos/expo-photo-device.ts`
- `app.json` read in a node test: `apps/mobile/src/features/shell/fonts.test.ts`
- Sign out steps: `apps/mobile/src/features/auth/sign-out.ts`, `app-auth.ts`
- Expo docs (SDK 58): `https://docs.expo.dev/versions/v58.0.0/sdk/notifications/`
