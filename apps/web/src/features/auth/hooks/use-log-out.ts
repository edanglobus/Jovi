import { useState } from "react";
import { logOut } from "../web-auth";

/** Log out, and whether it failed: a remembered session not ended on the server stays (B118). */
export function useLogOut() {
  const [failed, setFailed] = useState(false);
  const tryLogOut = async () => {
    setFailed(false);
    try {
      await logOut();
    } catch {
      setFailed(true);
    }
  };
  return { failed, logOut: tryLogOut };
}
