// Inside it a Card and a GroupCard have the Servlex look (design/v4/servlex-look): the title stands over a plain white
// card. So a card of today's pages can be on a new page without being written twice. Goes with the old pages (B920).
import { createContext, createElement, type ReactNode, useContext } from "react";

const OpenGroups = createContext(false);

export const NewGroups = ({ isOn = true, children }: { isOn?: boolean; children: ReactNode }) =>
  createElement(OpenGroups, { value: isOn }, children);

/** Inside it a secondary Button is gray with no line: its card is white already (`PictureCard`). */
const OnWhiteCard = createContext(false);

/** `isOn` false: buttons that stand on the gray of a sheet, between its cards. */
export const WhiteCard = ({ isOn = true, children }: { isOn?: boolean; children: ReactNode }) =>
  createElement(OnWhiteCard, { value: isOn }, children);

export const useOnWhiteCard = (): boolean => useContext(OnWhiteCard);

export const useNewGroups = (): boolean => useContext(OpenGroups);

/** What a question over the page needs of the phone it is on. */
export type SheetRoom = { insets: { top: number; bottom: number }; closeLabel: string };

/** Around the whole app: every `Dialog` comes up from the bottom (design/v4/servlex-look/29-small-questions.webp). */
const Questions = createContext<SheetRoom | null>(null);

export const QuestionsBelow = ({
  isOn,
  children,
  ...room
}: SheetRoom & { isOn: boolean; children: ReactNode }) =>
  createElement(Questions, { value: isOn ? room : null }, children);

export const useQuestionRoom = (): SheetRoom | null => useContext(Questions);
