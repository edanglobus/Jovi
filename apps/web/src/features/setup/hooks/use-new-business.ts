// Setup steps 1 and 2 of a person with no business (B275, B322). The gate keeps one page over both
// addresses, so Back loses nothing. The address holds the trade and the id, so a reload keeps those,
// and the id also after Back.
// Spec: agent-os/specs/2026-12-23-0044-web-setup-first-steps
import { isUuidV7, type TradePackKey, uuidv7 } from "@jovi/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { getApi } from "../../../api";
import type { TextKey } from "../../../i18n";
import { getWebAuth, holdSetUpPage, useBusinesses, useOnce } from "../../auth";
import { browserTimeZone, saveNewBusiness, sendLogoInTime } from "../business-steps";
import { keep } from "../kept";
import {
  SETUP_BUSINESS_PATH,
  SETUP_JOB_TYPES_PATH,
  SETUP_PATH,
  type SetupBusinessSearch,
  setupBusinessSearch,
  setupSearch,
} from "../setup-steps";
import { watchSession } from "../watch-session";
import { useBusinessForm } from "./use-business-form";

/**
 * Once the call may have made the business, a refreshed token (now or later) holds it before its phone
 * is saved: this keeps the setup page up until done or the page closes, through every failed try.
 */
function useHold() {
  const release = useRef<(() => void) | null>(null);
  const hold = {
    start: () => {
      release.current ??= holdSetUpPage();
    },
    end: () => {
      release.current?.();
      release.current = null;
    },
  };
  // biome-ignore lint/correctness/useExhaustiveDependencies: only when the page closes
  useEffect(() => hold.end, []);
  return hold;
}

function addressOf(path: string, search: Record<string, unknown>): SetupBusinessSearch {
  if (path === SETUP_BUSINESS_PATH) return setupBusinessSearch(search);
  return path === SETUP_PATH ? setupSearch(search) : {};
}

export function useNewBusiness() {
  const navigate = useNavigate();
  const client = useQueryClient();
  const businesses = useBusinesses();
  const location = useRouterState({ select: (state) => state.location });
  const address = addressOf(location.pathname, location.search as Record<string, unknown>);
  const [trade, setTrade] = useState<TradePackKey | null>(null);
  // One id for every try. Only the API's "taken" changes it.
  const [id, setId] = useState(() =>
    address.businessId && isUuidV7(address.businessId) ? address.businessId : uuidv7(),
  );
  const [isTradeMissing, setTradeMissing] = useState(false);
  const [isMade, setMade] = useState(false);
  const [isTried, setTried] = useState(false);
  const [error, setError] = useState<TextKey | null>(null);
  const fields = useBusinessForm({ name: "", phone: "" });
  const { busy, once } = useOnce();
  const hold = useHold();

  if (address.trade && address.trade !== trade) setTrade(address.trade);
  const isInToken = businesses[id] !== undefined;
  // Once the business is there its trade can't change: step 2 at any address.
  const isThere = isMade || isInToken;
  const step = trade && (address.trade || isThere) ? 2 : 1;

  const toBusiness = (businessId: string, picked: TradePackKey, replace = false) =>
    navigate({ to: SETUP_BUSINESS_PATH, search: { trade: picked, businessId }, replace });
  const toTrade = (businessId: string, replace = false) =>
    navigate({ to: SETUP_PATH, search: { businessId }, replace });

  useEffect(() => {
    if (address.businessId === id) return;
    // A link with no id, or one the API would refuse, and a new id after "taken".
    if (address.trade) void toBusiness(id, address.trade, true);
    // The browser's back button after a try that may have made the business: a reload must keep its id.
    else if (isTried && !isInToken) void toTrade(id, true);
  });

  /** The part a retry does again; undefined when it failed, with its line shown. */
  const make = async (picked: TradePackKey) => {
    const input = { form: fields.form, id, trade: picked, timeZone: browserTimeZone() };
    const result = await saveNewBusiness(getApi(), getWebAuth().refresher, input);
    if (result.kind === "id_taken") setId(uuidv7());
    if (result.kind === "done" || (result.kind === "failed" && result.isMade)) setMade(true);
    if (result.kind === "done") return result;
    setError(result.kind === "failed" ? result.error : "setUp.failed");
    return undefined;
  };

  const save = () =>
    once(async () => {
      if (!trade || !fields.check()) return;
      const isOver = watchSession();
      setError(null);
      setTried(true);
      hold.start();
      const made = await make(trade);
      if (!made || isOver()) return;
      const logo = fields.logo ? await sendLogoInTime(id, fields.logo.file) : "saved";
      if (isOver()) return;
      keep(client, id, { logo, savedPack: made.savedPack, trade: made.savedPack ?? trade });
      await navigate({ to: SETUP_JOB_TYPES_PATH, search: { businessId: id } });
      hold.end();
    });

  return {
    step,
    trade,
    isTradeMissing,
    pickTrade: (picked: TradePackKey) => {
      setTrade(picked);
      setTradeMissing(false);
    },
    toStep2: () => {
      if (!trade) return setTradeMissing(true);
      void toBusiness(id, trade);
    },
    fields,
    error,
    busy,
    save: () => void save(),
    back: isThere
      ? undefined
      : () => {
          setError(null);
          void toTrade(id);
        },
    finishLater: isInToken ? () => void navigate({ to: "/" }).then(hold.end) : undefined,
  } as const;
}
