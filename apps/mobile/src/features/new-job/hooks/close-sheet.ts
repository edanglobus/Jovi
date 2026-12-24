import { router } from "expo-router";

/** Closes the form to the tab under it. */
export const closeSheet = () => (router.canGoBack() ? router.back() : router.replace("/today"));
