// Which map app? (B771) An iPhone has no question of its own, so its action sheet asks. Android asks by
// itself for a `geo:` link.
import { directionsUrl, type MapApp, mapAppUrl } from "@jovi/shared";
// biome-ignore lint/correctness/useReactNativePlatformComponents: used after the check for iOS below
import { ActionSheetIOS, Linking, Platform } from "react-native";
import { t } from "../../i18n";
import { canCopy, copyText } from "../copy-details";

/** iOS answers only for schemes in `LSApplicationQueriesSchemes` (app.json); an older build says no. */
const hasWaze = () => Linking.canOpenURL("waze://").catch(() => false);

/** Google Maps is there without its app too: its link opens the browser. */
const appsToAsk = async (): Promise<MapApp[]> =>
  (await hasWaze()) ? ["apple", "google", "waze"] : ["apple", "google"];

/** Opens directions; `onFail`: no app could open them. */
export async function openDirections(address: string, onFail: () => void): Promise<void> {
  const open = (url: string) => void Linking.openURL(url).catch(onFail);
  if (Platform.OS !== "ios") return open(directionsUrl(address, "android"));

  const choices = [
    ...(await appsToAsk()).map((app) => ({
      label: t(`maps.${app}`),
      pick: () => open(mapAppUrl(app, address)),
    })),
    ...(canCopy() ? [{ label: t("maps.copyAddress"), pick: () => void copyText(address) }] : []),
  ];
  ActionSheetIOS.showActionSheetWithOptions(
    {
      title: address,
      options: [...choices.map(({ label }) => label), t("maps.cancel")],
      cancelButtonIndex: choices.length,
    },
    (index) => choices[index]?.pick(),
  );
}
