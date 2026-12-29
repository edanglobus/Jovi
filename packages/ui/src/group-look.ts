// Inside it a Card and a GroupCard have the Servlex look (design/v4/servlex-look): the title stands over a plain white
// card. So a card of today's pages can be on a new page without being written twice. Goes with the old pages (B920).
import { createContext, createElement, type ReactNode, useContext } from "react";

const OpenGroups = createContext(false);

export const NewGroups = ({ isOn = true, children }: { isOn?: boolean; children: ReactNode }) =>
  createElement(OpenGroups, { value: isOn }, children);

export const useNewGroups = (): boolean => useContext(OpenGroups);
