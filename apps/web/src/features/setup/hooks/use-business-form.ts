// The fields of setup step 2 (B322): the name, the phone and a logo picked but not sent yet.
import { useEffect, useRef, useState } from "react";
import { fileProblem } from "../../ui";
import { type BusinessForm, type BusinessLines, checkBusiness } from "../business-steps";

interface PickedLogo {
  file: File;
  /** The browser's own copy, to show it. */
  url: string;
}

export function useBusinessForm(start: BusinessForm) {
  const [form, setForm] = useState(start);
  const [lines, setLines] = useState<BusinessLines>({});
  const [logo, setLogo] = useState<PickedLogo | null>(null);
  const [logoProblem, setLogoProblem] = useState<string | null>(null);
  const url = useRef<string | null>(null);
  const show = (next: PickedLogo | null) => {
    if (url.current) URL.revokeObjectURL(url.current);
    url.current = next?.url ?? null;
    setLogo(next);
  };
  useEffect(
    () => () => {
      if (url.current) URL.revokeObjectURL(url.current);
    },
    [],
  );

  return {
    form,
    lines,
    logo,
    logoProblem,
    change: (changes: Partial<BusinessForm>) => setForm((now) => ({ ...now, ...changes })),
    /** Shows every field's line; true when all is good. */
    check: () => {
      const found = checkBusiness(form);
      setLines(found);
      return Object.keys(found).length === 0;
    },
    pickLogo: (file: File) => {
      const problem = fileProblem(file);
      setLogoProblem(problem);
      show(problem ? null : { file, url: URL.createObjectURL(file) });
    },
    removeLogo: () => {
      setLogoProblem(null);
      show(null);
    },
  };
}

export type BusinessFormState = ReturnType<typeof useBusinessForm>;
