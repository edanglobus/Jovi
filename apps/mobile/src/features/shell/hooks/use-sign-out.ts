// The Me tab's Sign out (B243): signs out at once, or holds the warning while changes wait.
// Rules in ../sign-out-warning.ts.
import { useState } from "react";
import { signOut } from "../../auth";
import { createSignOutFlow, type SignOutWarning } from "../sign-out-warning";
import { currentUnsentSource } from "./use-waiting";

const flow = createSignOutFlow({ signOut, source: currentUnsentSource });

export function useSignOut() {
  const [warning, setWarning] = useState<SignOutWarning | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (step: () => Promise<SignOutWarning | null>) => {
    if (busy) return;
    setBusy(true);
    try {
      setWarning(await step());
    } finally {
      setBusy(false);
    }
  };

  return {
    warning,
    busy,
    signOut: () => void run(() => flow.start()),
    stay: () => setWarning(null),
    drop: () =>
      void run(async () => {
        await flow.dropAndSignOut();
        return null;
      }),
  };
}
