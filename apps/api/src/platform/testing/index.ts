// Test helpers for API tests, most of them for a real database (`pnpm test:db`). Only test files
// may import them.

export { createTestEmailCap } from "./email-cap";
export { errorTextWithoutId } from "./error-text";
export {
  expectNoCrash,
  inOrderAtJobRow,
  inOrderAtRow,
  inOrderAtUserRow,
  untilWaiting,
  waitingBehind,
} from "./gate";
export { letItRun, noWait } from "./no-wait";
export { createTestUses } from "./paid-uses";
export { type Pressed, pressButton } from "./press-button";
export { queueReceipt } from "./queue-receipt";
export { recordQueries } from "./record-queries";
export {
  codeClaims,
  createSignedTokens,
  noCodeClaims,
  type SignedTokens,
} from "./signed-tokens";
export { startTestDb, type TestDb, type TestDbOptions } from "./test-db";
