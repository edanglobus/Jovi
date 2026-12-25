import { type Href, router } from "expo-router";

/** Back, or to `href` when nothing is behind the page (it was opened from a link or a push). */
export const backOr = (href: Href) => (router.canGoBack() ? router.back() : router.replace(href));
