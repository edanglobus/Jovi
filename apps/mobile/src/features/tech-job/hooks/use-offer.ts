// The tech's offer, Accept and Pass (F2). Rules live in ../offer.ts and
// ../offer-press.ts; this wires them to React.
import { getOffer, type OfferView } from "@jovi/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useFocusEffect, useNavigation } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  ApiFailure,
  api,
  refreshSession,
  sessionStore,
  useSignedIn,
  valueOrThrow,
} from "../../auth";
import { workKeyFor } from "../moved-job";
import { type OfferAnswer, offerFlow, pressDecides } from "../offer-press";
import { screenState } from "../screen-state";
import { offersKey } from "./use-offer-list";
import { pressHold } from "./use-open-offer";

export const offerKey = (businessId: string, jobId: string) => ["offer", businessId, jobId];

export function useOffer(businessId: string, jobId: string) {
  const queryClient = useQueryClient();
  const userId = useSignedIn()?.userId;
  const [answer, setAnswer] = useState<OfferAnswer | null>(null);
  // Opened by a push button (B361): its answer goes out first, without reading the offer.
  const [fromPress, setFromPress] = useState(() => pressHold.has(businessId, jobId));
  const sendingPress = pressDecides(fromPress, answer);
  const navigation = useNavigation();
  // The answer came while another screen was on top: go on once back here.
  const [leave, setLeave] = useState<(() => void) | null>(null);
  useFocusEffect(
    useCallback(() => {
      if (leave === null) return;
      setLeave(null);
      leave();
    }, [leave]),
  );
  const offer = useQuery({
    queryKey: offerKey(businessId, jobId),
    enabled: !sendingPress,
    queryFn: async () =>
      valueOrThrow(await api.call(getOffer, { params: { jobId }, query: { businessId } })).offer,
  });

  const flow = offerFlow({
    businessId,
    jobId,
    hold: pressHold,
    call: api.call,
    refreshSession,
    session: sessionStore,
    now: Date.now,
    router,
    reread: () => {
      void queryClient.invalidateQueries({ queryKey: offerKey(businessId, jobId) });
      void queryClient.invalidateQueries({ queryKey: offersKey });
    },
    // The job screen reads a Read<JobWork>: a fresh answer, not the saved copy.
    saveWork: (work) =>
      queryClient.setQueryData(workKeyFor(userId, businessId, jobId), {
        value: work,
        saved: false,
      }),
    isFocused: () => navigation.isFocused(),
    leaveLater: (step) => setLeave(() => step),
  });

  const accept = useMutation({
    mutationFn: async (shown: OfferView) => setAnswer(await flow.accept(shown.jobType)),
  });
  const pass = useMutation({ mutationFn: async () => setAnswer(await flow.pass()) });
  const { mutate: sendPress } = useMutation({
    mutationFn: async () => {
      const sent = await flow.sendPress();
      if (sent === null) setFromPress(false);
      else setAnswer(sent);
    },
    onError: () => setFromPress(false),
  });
  useEffect(() => {
    if (fromPress) sendPress();
  }, [fromPress, sendPress]);

  const errorCode = offer.error instanceof ApiFailure ? offer.error.code : null;
  const state = sendingPress
    ? "loading"
    : screenState({
        isPending: offer.isPending,
        hasData: offer.data !== undefined,
        errorCode,
      });
  return { offer, state, accept, pass, answer };
}
