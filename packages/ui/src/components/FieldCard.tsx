// Phone FieldCard (B959, design/v4/servlex-look, picture 18): the fields of one form in one white card. Inside it an
// Input, PasswordInput or PhoneInput is a row: its name small on top, no box of its own, a line between two.
// On today's pages it draws nothing, so a form is written once for both looks.
import { createContext, type ReactNode, useContext } from "react";
import { useNewGroups } from "../group-look";
import { GroupCard } from "./GroupCard";

const InCard = createContext(false);
/** The field is a row of a card. */
export const useIsFieldRow = (): boolean => useContext(InCard);

/** Fields one by one or a list; fields in one fragment get no lines. */
export function FieldCard({ children }: { children: ReactNode }) {
  if (!useNewGroups()) return children;
  return (
    <InCard value={true}>
      <GroupCard>{children}</GroupCard>
    </InCard>
  );
}
