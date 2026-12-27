/** The check of paid features for a module test without a database: every use is taken. */
export const createTestUses = () => ({
  take: async () => "taken" as const,
  giveBack: async () => "given_back" as const,
});
