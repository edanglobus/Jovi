import { type Href, useNavigation, useRoute } from "expo-router";
import { useState } from "react";
import { backOr } from "../back";
import { nameBehind, type Place } from "../page-back";

/** Where a page belongs, for when nothing is behind it: it was opened from a push or a link. */
export type PageParent = { label: string; href: Href };

type Navigation = { getState?: () => Place | undefined; getParent?: () => Navigation | undefined };

/** The navigators around a page, its own one first. */
function placesOf(navigation: Navigation | undefined): Place[] {
  if (!navigation) return [];
  const place = navigation.getState?.();
  return [...(place ? [place] : []), ...placesOf(navigation.getParent?.())];
}

/** The way back of a page: the name of the page behind it, or of its parent (B820). */
export function usePageBack({ label, href }: PageParent) {
  const navigation = useNavigation() as unknown as Navigation;
  const { key } = useRoute();
  // Read once: the name must not change while the page slides away.
  const [behind] = useState(() => nameBehind(key, placesOf(navigation)));
  return { label: behind ?? label, onPress: () => backOr(href) };
}
