// One business's get started card (B330), read while Today is in front. Rules in ../get-started.ts.
import { codeOf } from "@jovi/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useIsFocused } from "expo-router";
import { useState } from "react";
import { api, useSignedIn } from "../../auth";
import { useAppActive } from "../../shell";
import { getStartedOptions, getStartedView, hideFlow } from "../get-started";

export function useGetStarted(businessId: string) {
  const businesses = useSignedIn()?.businesses ?? {};
  const focused = useIsFocused();
  const appActive = useAppActive();
  const client = useQueryClient();
  const { data, error } = useQuery(
    getStartedOptions(api, businessId, { focused, appActive, businesses }),
  );
  const [flow] = useState(() => hideFlow({ api, client, businessId }));
  const [hiding, setHiding] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);

  const hide = async () => {
    setHiding(true);
    const outcome = await flow.press();
    if (outcome.kind === "busy") return;
    setHiding(false);
    setFailed(outcome.kind === "failed" ? outcome.line : null);
  };

  return {
    card: getStartedView({ data, errorCode: codeOf(error) }, businessId, businesses),
    /** "Couldn't hide this. Try again." */
    failed,
    /** Hide is on its way. */
    hiding,
    hide: () => void hide(),
  };
}
