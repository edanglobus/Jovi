// The state of setup's two steps (B473): one page, so Back to the trade loses nothing that was typed.
import { makeBusiness, type TradePackKey, uuidv7 } from "@jovi/shared";
import { useQueryClient } from "@tanstack/react-query";
import { getRandomBytes } from "expo-crypto";
import { usePreventRemove } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { t } from "../../../i18n";
import { api, deviceStorage, refreshSession, useSignedIn } from "../../auth";
import { backOr } from "../../shell";
import {
  type BusinessErrors,
  type BusinessForm,
  checkBusiness,
  keptBusinessId,
  phoneTimeZone,
  problemOf,
  renewBusinessId,
} from "../set-up";

const newId = () => uuidv7({ randomBytes: getRandomBytes });
/** The phone's refresh doesn't say if it worked: with the old token the next call is refused, and Continue tries again. */
const refresh = () => refreshSession().then(() => true);

export function useSetUp() {
  const signedIn = useSignedIn();
  const queryClient = useQueryClient();
  // A second business is not made here (B431), also from a link.
  const [hasOne] = useState(() => Object.keys(signedIn?.businesses ?? {}).length > 0);
  const [step, setStep] = useState<1 | 2>(1);
  const [trade, setTrade] = useState<TradePackKey | null>(null);
  const [form, setForm] = useState<BusinessForm>({ name: "", phone: "" });
  const [errors, setErrors] = useState<BusinessErrors>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [state, setState] = useState<"open" | "saving" | "done">("open");
  // Once the business is there its trade can't change, so Back leaves setup.
  const [isMade, setMade] = useState(false);
  // One id for every try of this page.
  const id = useRef<string | null>(null);
  const isSaving = useRef(false);
  const isOpen = useRef(true);

  useEffect(() => {
    isOpen.current = true;
    return () => {
      isOpen.current = false;
    };
  }, []);

  const toTrade = () => {
    if (state === "saving") return;
    setProblem(null);
    setStep(1);
  };
  // The swipe and Android's back too. Nothing leaves while the business is being made.
  usePreventRemove(state === "saving" || (step === 2 && !isMade && state === "open"), toTrade);
  // In an effect: the page may leave only once the line above is off.
  useEffect(() => {
    if (state === "done") backOr("/");
  }, [state]);

  const make = async (picked: TradePackKey, userId: string) => {
    const owned = signedIn?.businesses ?? {};
    id.current ??= await keptBusinessId(deviceStorage, { userId, owned, newId });
    const result = await makeBusiness(api, refresh, {
      ...form,
      id: id.current,
      trade: picked,
      timeZone: phoneTimeZone(),
    });
    // Closed: the person has signed out, so nothing goes to the cache.
    if (!isOpen.current) return;
    if (result.kind === "done") {
      void queryClient.invalidateQueries();
      setState("done");
      return;
    }
    if (result.kind === "id_taken") {
      id.current = await renewBusinessId(deviceStorage, userId, newId);
      setProblem(problemOf(null));
    } else {
      if (result.isMade) setMade(true);
      setProblem(problemOf(result.code));
    }
    setState("open");
  };

  const save = async () => {
    if (isSaving.current || !trade || !signedIn) return;
    const found = checkBusiness(form);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    isSaving.current = true;
    setProblem(null);
    setState("saving");
    await make(trade, signedIn.userId).catch(() => {
      setProblem(problemOf(null));
      setState("open");
    });
    isSaving.current = false;
  };

  return {
    hasOne,
    step,
    trade,
    form,
    errors,
    problem,
    isSaving: state !== "open",
    pickTrade: (picked: TradePackKey) => {
      setTrade(picked);
      setProblem(null);
    },
    toBusiness: () => (trade ? setStep(2) : setProblem(t("setUp.trade.missing"))),
    /** A typed field's error goes until the next press. */
    type: (field: keyof BusinessForm, value: string) => {
      setForm((now) => ({ ...now, [field]: value }));
      setErrors(({ [field]: _old, ...others }) => others);
    },
    save: () => void save(),
    back: () => (step === 2 && !isMade ? toTrade() : backOr("/")),
  };
}
