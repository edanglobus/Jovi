// Web FormNote (design v4 login): one line in a form that belongs to no single field.
import type { ReactNode } from "react";
import { cn } from "./cn";

export type FormNoteProps = {
  /** `error` is red and read out at once. */
  tone?: "neutral" | "error";
  /** `center`: the line under a form, e.g. "New here? Create an account". */
  align?: "start" | "center";
  children: ReactNode;
};

export function FormNote({ tone = "neutral", align = "start", children }: FormNoteProps) {
  const error = tone === "error";
  return (
    <p
      role={error ? "alert" : undefined}
      className={cn(
        "m-0 font-sans text-body-small",
        error ? "font-[500] text-status-danger" : "text-text-tertiary",
        align === "center" && "text-center",
      )}
    >
      {children}
    </p>
  );
}
