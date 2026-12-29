// Inside it a Card and a GroupCard have the Servlex look (design/v4/servlex-look): the title stands over a plain white
// card. So a card of today's pages can be on a new page without being written twice. Goes with the old pages (B920).
import { createContext, createElement, type ReactNode, useContext } from "react";

const OpenGroups = createContext(false);

export const NewGroups = ({ isOn = true, children }: { isOn?: boolean; children: ReactNode }) =>
  createElement(OpenGroups, { value: isOn }, children);

/** Inside it a secondary Button is gray with no line: its card is white already (`PictureCard`). */
const OnWhiteCard = createContext(false);

export const WhiteCard = ({ children }: { children: ReactNode }) =>
  createElement(OnWhiteCard, { value: true }, children);

export const useOnWhiteCard = (): boolean => useContext(OnWhiteCard);

export const useNewGroups = (): boolean => useContext(OpenGroups);
