// The Look card of Settings > Appearance (B672, design/v4/backgrounds/web-appearance).
import { PictureChoices } from "@jovi/ui/web";
import { useId, useSyncExternalStore } from "react";
import { t } from "../../../i18n";
import { getLookStore } from "../look-store";
import { LookPicture } from "./LookPicture";
import "../appearance.css";

export function LookCard() {
  const { choice, pick, subscribe } = getLookStore();
  const titleId = useId();
  const choices = [
    { value: "light", label: t("settings.appearance.look.light"), looks: ["light"] },
    { value: "dark", label: t("settings.appearance.look.dark"), looks: ["dark"] },
    { value: "device", label: t("settings.appearance.look.device"), looks: ["light", "dark"] },
  ] as const;
  return (
    <section className="appearance-card" aria-labelledby={titleId}>
      <div className="appearance-head">
        <h2 id={titleId}>{t("settings.appearance.look")}</h2>
        <p>{t("settings.appearance.lookLine")}</p>
      </div>
      <PictureChoices
        label={t("settings.appearance.look")}
        choices={choices.map(({ looks, ...one }) => ({
          ...one,
          picture: <LookPicture looks={looks} />,
        }))}
        picked={useSyncExternalStore(subscribe, choice)}
        onPick={pick}
      />
    </section>
  );
}
