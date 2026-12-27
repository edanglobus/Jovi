// The steps of one import. The API reads the file again after every change, and what it answers is
// what shows: nothing is worked out here.
import {
  type ImportChoices,
  type ImportPicture,
  type JobImport,
  MAX_IMPORT_FILE_BYTES,
  uuidv7,
} from "@jovi/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { checkFile, type PickedFile, problemOf, sendImport } from "../api";

export type ImportStep = "file" | "columns" | "names" | "check" | "rows" | "done";

async function readPicked(file: File): Promise<PickedFile> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = "";
  // In pieces: a call can't take millions of arguments.
  for (let at = 0; at < bytes.length; at += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
  }
  return { name: file.name.slice(-200), base64: btoa(binary) };
}

/** Nothing in the file to match with a tech or a job type. */
const hasNames = ({ techs, jobTypes }: ImportPicture) =>
  techs.length > 0 || jobTypes.some((one) => one.name !== "");

interface Read {
  file: PickedFile;
  choices: ImportChoices;
  picture: ImportPicture;
}

export function useImport(businessId: string) {
  const client = useQueryClient();
  const [step, setStep] = useState<ImportStep>("file");
  const [read, setRead] = useState<Read | null>(null);
  /** What the person just picked, on screen while the API reads. */
  const [asked, setAsked] = useState<ImportChoices | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [triedName, setTriedName] = useState("");
  const [saved, setSaved] = useState<JobImport | null>(null);
  /** The last question: an answer to an older one is dropped. */
  const turn = useRef(0);
  /** One id for one yes, also when it is sent again. */
  const importId = useRef<string | null>(null);

  const check = async (file: PickedFile, choices: ImportChoices): Promise<ImportPicture | null> => {
    turn.current += 1;
    const mine = turn.current;
    importId.current = null;
    setAsked(choices);
    setBusy(true);
    setProblem(null);
    const answer = await checkFile(businessId, file, choices);
    if (mine !== turn.current) return null;
    setBusy(false);
    setAsked(null);
    if (!answer.ok) {
      setProblem(problemOf(answer));
      return null;
    }
    setRead({ file, choices, picture: answer.value.picture });
    return answer.value.picture;
  };

  const pick = async (file: File) => {
    setTriedName(file.name);
    setSaved(null);
    setProblem(null);
    if (file.size > MAX_IMPORT_FILE_BYTES) return setProblem("too_big");
    if (file.size === 0) return setProblem("empty");
    let picked: PickedFile;
    try {
      picked = await readPicked(file);
    } catch {
      // The file moved, or a folder was dropped.
      return setProblem("broken");
    }
    if (await check(picked, {})) setStep("columns");
  };

  const change = (next: (choices: ImportChoices, picture: ImportPicture) => ImportChoices) => {
    if (read) void check(read.file, next(asked ?? read.choices, read.picture));
  };

  const save = async () => {
    const seen = read?.picture.check;
    if (!read || !seen || busy) return;
    importId.current ??= uuidv7();
    setBusy(true);
    setProblem(null);
    const { file, choices } = read;
    const answer = await sendImport({
      id: importId.current,
      businessId,
      file,
      choices,
      seen: { jobs: seen.jobs, chargedCents: seen.chargedCents },
    });
    setBusy(false);
    if (answer.ok) {
      setSaved(answer.value.import);
      setStep("done");
      // History, Jobs, Customers and Insights all have more now.
      void client.invalidateQueries();
      return;
    }
    const why = problemOf(answer);
    if (why === "import_changed" || why === "import_not_ready") {
      const picture = await check(file, choices);
      if (picture?.problem) setStep("columns");
    }
    setProblem(why);
  };

  const picture = read?.picture ?? null;
  const restart = () => {
    turn.current += 1;
    setStep("file");
    setRead(null);
    setAsked(null);
    setBusy(false);
    setProblem(null);
  };
  return {
    step,
    picture,
    choices: asked ?? read?.choices ?? {},
    busy,
    problem,
    triedName,
    saved,
    pick,
    change,
    save,
    restart,
    goTo: (next: ImportStep) => {
      setProblem(null);
      setStep(next);
    },
    /** Names shows only when the file has some. */
    afterColumns: (): ImportStep => (picture && hasNames(picture) ? "names" : "check"),
    beforeCheck: (): ImportStep => (picture && hasNames(picture) ? "names" : "columns"),
  };
}

export type ImportView = ReturnType<typeof useImport>;
