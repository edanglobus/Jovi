// The app's one delete mark and wipe (B324), on the phone's secure storage. Features add their wipe
// at module load; the sweep at app start runs once the session loads, which is after that.
import { deviceStorage, sessionStore } from "../../auth";
import { createAccountWipe } from "../account-wipe";
import { personFiles } from "../share-device";

export const accountWipe = createAccountWipe({
  storage: deviceStorage,
  session: sessionStore,
  now: Date.now,
});
export const onAccountWipe = accountWipe.onAccountWipe;

onAccountWipe(personFiles.remove);
accountWipe.watch();
