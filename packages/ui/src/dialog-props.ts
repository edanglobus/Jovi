// What a `Dialog` is given, in both looks: the centered card and the sheet from the bottom.
import type { ReactNode } from "react";

export interface DialogAction {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
}

export interface DialogProps {
  visible: boolean;
  title: string;
  body: string;
  /** What the person picks before the main button (ChoiceChips), under the body. */
  children?: ReactNode;
  /** A failed try, in red under the body (Settle "Couldn't complete settlement"). */
  failed?: string | null;
  /** The accent button. `danger`: it takes something away, so it is red (only as a sheet). */
  main: DialogAction & { danger?: boolean };
  /** None when there is nothing to choose. Ghost button, or red text when `danger` (sign out "drop them"). */
  second?: (DialogAction & { danger?: boolean }) | undefined;
  /** Under them, when a third way out is needed ("Stay"): does nothing but close. */
  last?: DialogAction | undefined;
  /** Android back button: the screen's safe choice. */
  onClose: () => void;
  /** Story only: the card without the Modal. */
  inline?: boolean;
}
