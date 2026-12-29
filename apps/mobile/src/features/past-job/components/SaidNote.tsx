// What Mark paid said once it closed (B933).
import { FormNote } from "@jovi/ui";
import type { PaidNote } from "../../not-paid";

export const SaidNote = ({ note }: { note: PaidNote | null }) =>
  note ? (
    <FormNote announce tone={note.isError ? "error" : "neutral"}>
      {note.text}
    </FormNote>
  ) : null;
