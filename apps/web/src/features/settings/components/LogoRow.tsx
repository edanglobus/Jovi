// The Logo row (B148, a row since B474): it never opens; a picked or dropped file is saved at once.
import { TextLink } from "@jovi/ui/web";
import { type ReactNode, useId, useRef } from "react";
import { t } from "../../../i18n";
import { type BusinessLogoState, fileSize } from "../hooks/use-business-logo";
import { LogoTile } from "./LogoTile";
import { RowLoading, RowValue, SettingRow } from "./SettingRow";

function About({ logo, name }: { logo: BusinessLogoState; name: string }): ReactNode {
  if (logo.state === "loading") return <RowLoading />;
  if (logo.state === "failed") {
    return <span className="settings-value-none">{t("settings.logo.loadFailed")}</span>;
  }
  const shown = logo.logo;
  return (
    <span className="settings-logo">
      <LogoTile url={shown?.url} name={name} />
      <span>
        {shown ? (
          <RowValue value={shown.fileName} note={fileSize(shown.sizeBytes)} />
        ) : (
          <>
            <span className="settings-value-none">{t("settings.logo.initials")}</span>
            <span className="settings-note">{t("settings.logo.rule")}</span>
          </>
        )}
      </span>
    </span>
  );
}

export function LogoRow({ logo, name }: { logo: BusinessLogoState; name: string }) {
  const titleId = useId();
  const input = useRef<HTMLInputElement>(null);
  const hasLogo = logo.logo !== null;
  const pick = (files: FileList | null) => {
    const file = files?.[0];
    if (file && !logo.busy) logo.upload(file);
  };
  return (
    <SettingRow
      title={t("settings.logo.title")}
      titleId={titleId}
      onDrop={(event) => {
        // Else the browser leaves the page to open the file.
        event.preventDefault();
        pick(event.dataTransfer.files);
      }}
      end={
        <>
          <input
            ref={input}
            type="file"
            accept="image/png,image/jpeg"
            hidden
            aria-labelledby={titleId}
            onChange={({ target }) => {
              pick(target.files);
              target.value = "";
            }}
          />
          {logo.state === "ready" ? (
            <TextLink disabled={logo.busy} onClick={() => input.current?.click()}>
              {t(hasLogo ? "settings.logo.replace" : "settings.logo.upload")}
            </TextLink>
          ) : null}
          {logo.state === "failed" ? (
            <TextLink onClick={logo.retry}>{t("ui.error.retry")}</TextLink>
          ) : null}
          {hasLogo ? (
            <TextLink disabled={logo.busy} onClick={logo.remove}>
              {t("settings.logo.remove")}
            </TextLink>
          ) : null}
        </>
      }
    >
      <About logo={logo} name={name} />
      {logo.busy ? (
        <span role="status" className="settings-note">
          {t("settings.logo.uploading")}
        </span>
      ) : null}
      {logo.problem ? (
        <span role="alert" className="settings-problem">
          {logo.problem}
        </span>
      ) : null}
    </SettingRow>
  );
}
