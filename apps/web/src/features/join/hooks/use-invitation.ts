import { useCallback, useEffect, useState } from "react";
import { getConfig } from "../../../config";
import { createWebApi } from "../../../web-api";
import { type Invitation, readInvitation } from "../invitation";

const currentHash = () => window.location.hash;

/** The invite of the link in the address bar; a new link in the same tab reads again. */
export function useInvitation(): { invitation: Invitation; retry: () => void } {
  const [ask, setAsk] = useState(() => ({ hash: currentHash() }));
  const [invitation, setInvitation] = useState<Invitation>({ state: "loading" });
  const retry = useCallback(() => setAsk({ hash: currentHash() }), []);

  useEffect(() => {
    const readNewLink = () =>
      setAsk((last) => (last.hash === currentHash() ? last : { hash: currentHash() }));
    window.addEventListener("hashchange", readNewLink);
    return () => window.removeEventListener("hashchange", readNewLink);
  }, []);

  useEffect(() => {
    let isOld = false;
    setInvitation({ state: "loading" });
    // No session here: the token in the link is the proof, whoever is signed in.
    const { call } = createWebApi({ baseUrl: getConfig().EXPO_PUBLIC_API_URL });
    void readInvitation(call, ask.hash).then((next) => {
      if (!isOld) setInvitation(next);
    });
    return () => {
      isOld = true;
    };
  }, [ask]);

  return { invitation, retry };
}
