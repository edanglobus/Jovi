// Step 1: drop a file, take our template, or let an AI fill it in.
import { MAX_IMPORT_ROWS } from "@jovi/shared";
import { Button, ButtonLink, Card, Icon } from "@jovi/ui/web";
import { type DragEvent, useRef, useState } from "react";
import { t } from "../../../i18n";
import { Banner, useCopy } from "../../ui";
import type { ImportView } from "../hooks/use-import";
import { count, fileProblemText } from "../words";

/** Made by `pnpm --filter @jovi/api import-template`. */
export const TEMPLATE_HREF = "/servlex-past-jobs.xlsx";
const ACCEPT = ".xlsx,.csv,.xls,text/csv";

function DropZone({ busy, onPick }: { busy: boolean; onPick: (file: File) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [isOver, setIsOver] = useState(false);
  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setIsOver(false);
    const file = event.dataTransfer.files[0];
    if (file && !busy) onPick(file);
  };
  return (
    <section
      aria-label={t("imports.drop")}
      className="import-drop"
      data-over={isOver || undefined}
      onDragOver={(event) => {
        event.preventDefault();
        setIsOver(true);
      }}
      onDragLeave={() => setIsOver(false)}
      onDrop={onDrop}
    >
      <Icon name="list" size={32} />
      <h2>{t("imports.drop")}</h2>
      <p>{t("imports.dropLine", { rows: count(MAX_IMPORT_ROWS) })}</p>
      <Button
        loading={busy}
        loadingLabel={t("imports.reading")}
        onClick={() => input.current?.click()}
      >
        {t("imports.choose")}
      </Button>
      <p className="import-promise">{t("imports.promise")}</p>
      <input
        ref={input}
        type="file"
        accept={ACCEPT}
        hidden
        aria-label={t("imports.choose")}
        onChange={(event) => {
          const file = event.target.files?.[0];
          // So the same file can be picked again once it is fixed.
          event.target.value = "";
          if (file) onPick(file);
        }}
      />
    </section>
  );
}

function TemplateCard() {
  return (
    <Card className="import-card">
      <h2>{t("imports.template.title")}</h2>
      <p>{t("imports.template.line")}</p>
      <ul className="import-lines">
        <li>{t("imports.template.needed")}</li>
        <li>{t("imports.template.nice")}</li>
      </ul>
      <div className="import-actions">
        <ButtonLink variant="secondary" icon="download" href={TEMPLATE_HREF} download>
          {t("imports.template.download")}
        </ButtonLink>
      </div>
    </Card>
  );
}

function AiCard() {
  const { copied, isRefused, copy } = useCopy<"ai">();
  const text = t("imports.ai.text");
  return (
    <Card className="import-card">
      <h2>{t("imports.ai.title")}</h2>
      <p>{t("imports.ai.line")}</p>
      <ol className="import-lines">
        <li>{t("imports.ai.first")}</li>
        <li>{t("imports.ai.second")}</li>
      </ol>
      <div className="import-actions">
        <Button variant="secondary" icon="copy" onClick={() => void copy("ai", text)}>
          {t("imports.ai.copy")}
        </Button>
        <span className="import-quiet" role="status">
          {copied ? t("imports.ai.copied") : t("imports.ai.careful")}
        </span>
      </div>
      {isRefused ? (
        <textarea
          className="import-text"
          readOnly
          value={text}
          aria-label={t("imports.ai.byHand")}
          onFocus={(event) => event.target.select()}
        />
      ) : null}
    </Card>
  );
}

export function StartStep({ view }: { view: ImportView }) {
  return (
    <>
      {view.problem ? (
        <Banner
          type="warning"
          title={t("imports.file.title", { file: view.triedName })}
          body={`${fileProblemText(view.problem)} ${t("imports.nothingSaved")}`}
        />
      ) : null}
      <DropZone busy={view.busy} onPick={(file) => void view.pick(file)} />
      <div className="import-two">
        <TemplateCard />
        <AiCard />
      </div>
    </>
  );
}
