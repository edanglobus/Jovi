// The words the phone test looks for, by their key in the app's en.ts: new words there need no
// change here, and a key that goes away fails scripts/phone-test.test.mjs.
// The names are the `${...}` of apps/mobile/e2e/close-job.yaml.
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { shown } from "./phone-money.mjs";

const root = resolve(import.meta.dirname, "../..");

/** The app's text for a key. */
export function wordOf(texts, key) {
  if (!(key in texts))
    throw new Error(`The app has no word "${key}": see scripts/e2e/phone-words.mjs`);
  return texts[key];
}

/** Maestro reads a text as a pattern: this one matches only the text itself. */
export const exactly = (text) => text.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&");

export async function phoneWords() {
  // The app's words are TypeScript: read with the tsx the API already has.
  const fromApi = createRequire(join(root, "apps/api/package.json"));
  const { tsImport } = await import(pathToFileURL(fromApi.resolve("tsx/esm/api")).href);
  const read = (file) =>
    tsImport(pathToFileURL(join(root, "apps/mobile/src/i18n", file)).href, import.meta.url);
  const [{ en }, { t }] = [await read("en.ts"), await read("index.ts")];
  const word = (key, values) => {
    wordOf(en, key);
    return exactly(t(key, values));
  };
  return {
    WELCOME_LOG_IN: word("auth.welcome.logIn"),
    NAME_FIELD: word("auth.logIn.name"),
    PASSWORD_FIELD: word("auth.logIn.password"),
    LOG_IN: word("auth.logIn.send"),
    ASK_NOTIFICATIONS: word("notifications.explainer.title"),
    NOT_NOW: word("notifications.explainer.notNow"),
    // The button on Today also says which job it is.
    OPEN_CLOSE: `${word("techJob.closeJob")}(: .*)?`,
    PRICE_FIELD: word("newJob.price"),
    CASH: word("close.method.cash"),
    KEEPS: word("close.youKeep"),
    GIVES: word("close.move.you_owe"),
    CLOSE_JOB: word("close.sendAmount", { amount: shown.pays }),
    KEEPS_AMOUNT: exactly(shown.keeps),
    GIVES_AMOUNT: exactly(shown.gives),
    ALL_SPLIT: word("close.doneTitle"),
    NEXT_JOB: word("close.nextJob"),
    NO_JOB_LEFT: word("techToday.emptyBody"),
  };
}
