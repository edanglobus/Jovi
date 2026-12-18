# Plan: Remove Expo web from apps/mobile (B98)

ADR 0016 makes `apps/mobile` iOS and Android only; the owner web is `apps/web`. Remove the
Expo web leftovers so the phone code has one path (keychain/keystore) and no browser branch.

1. Spec (this folder), approved per autopilot section 4
2. Red: one guard test in `apps/mobile` that reads config and source files
3. Green: delete the `web` script, `app.json` web block and favicon; drop the browser branches
   in `device-storage.ts` and `supabase-auth-client.ts`; fix comments that mention web
4. Verify, review (security-reviewer: auth storage), retro, PR
