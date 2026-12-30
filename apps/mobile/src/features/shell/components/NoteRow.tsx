// A note in a small sheet of the new look: a white card with its label inside (design/v4/servlex-look/29-small-questions).
import { GroupCard, InputRow, type InputRowProps } from "@jovi/ui";

export const NoteRow = (props: Omit<InputRowProps, "icon">) => (
  <GroupCard>
    <InputRow icon="message" multiline {...props} />
  </GroupCard>
);
