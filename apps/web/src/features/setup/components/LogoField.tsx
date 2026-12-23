// The logo of setup step 2 (B322): picked here, sent on Continue. A saved one is removed in Settings.
import type { BusinessLogo } from "@jovi/shared";
import { Button, TextLink } from "@jovi/ui/web";
import { useId, useRef } from "react";
import { t } from "../../../i18n";
import { LogoTile } from "../../ui";
import type { BusinessFormState } from "../hooks/use-business-form";

export function LogoField({
  fields,
  saved,
  name,
  busy,
}: {
  fields: BusinessFormState;
  /** null: none. undefined: it couldn't be read. */
  saved: BusinessLogo | null | undefined;
  name: string;
  busy: boolean;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const { logo, logoProblem } = fields;
  const url = logo?.url ?? saved?.url;
  const pick = (files: FileList | null) => {
    const file = files?.[0];
    if (file && !busy) fields.pickLogo(file);
  };
  const about =
    logo?.file.name ??
    saved?.fileName ??
    t(saved === undefined ? "logo.loadFailed" : "setUp.logoNone");
  return (
    <div className="setup-field">
      <span id={id} className="setup-label">
        {t("setUp.logo")}
      </span>
      {/* biome-ignore lint/a11y/noStaticElementInteractions: dropping is extra, Upload does the same */}
      <div
        className="setup-logo"
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          // Else the browser leaves the page to open the file.
          event.preventDefault();
          pick(event.dataTransfer.files);
        }}
      >
        <LogoTile url={url} name={name} />
        <span className="setup-logo-about">{about}</span>
        <input
          ref={input}
          type="file"
          accept="image/png,image/jpeg"
          hidden
          aria-labelledby={id}
          onChange={({ target }) => {
            pick(target.files);
            target.value = "";
          }}
        />
        {logo ? (
          <TextLink disabled={busy} onClick={fields.removeLogo}>
            {t("logo.remove")}
          </TextLink>
        ) : null}
        <Button
          variant="secondary"
          size="sm"
          disabled={busy}
          onClick={() => input.current?.click()}
        >
          {t(url ? "logo.replace" : "logo.upload")}
        </Button>
      </div>
      <p
        role={logoProblem ? "alert" : undefined}
        className="setup-line"
        data-wrong={logoProblem ? "" : undefined}
      >
        {logoProblem ?? t("logo.rule")}
      </p>
    </div>
  );
}
