// `/jobs/import` (B856): past jobs from Excel or CSV. Thin: the steps are `use-import.ts`.
import { useSearch } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { t } from "../../../i18n";
import { useBusinesses } from "../../auth";
import { Breadcrumb, EmptyState, firstBusinessWith, PageHeader } from "../../ui";
import { CheckStep } from "../components/CheckStep";
import { ColumnsStep } from "../components/ColumnsStep";
import { DoneStep } from "../components/DoneStep";
import { LeftOutRows } from "../components/LeftOutRows";
import { NamesStep } from "../components/NamesStep";
import { StartStep } from "../components/StartStep";
import { StepBars } from "../components/StepFrame";
import { YourImports } from "../components/YourImports";
import { type ImportView, useImport } from "../hooks/use-import";
import { usePastImports } from "../hooks/use-past-imports";
import { importSearch } from "../url";
import { many } from "../words";
import "../imports.css";

function Header({ view }: { view?: ImportView }) {
  const here = t("imports.title");
  const { picture, step } = view ?? {};
  return (
    <PageHeader
      eyebrow={<Breadcrumb above={[{ label: t("nav.jobs"), href: "/jobs" }]} here={here} />}
      title={here}
      subtitle={
        picture && step !== "done"
          ? t("imports.fileLine", {
              file: picture.fileName,
              rows: t("imports.rows", many(picture.rows)),
            })
          : t("imports.subtitle")
      }
    />
  );
}

function Step({ view }: { view: ImportView }) {
  const { picture, step } = view;
  if (!picture || step === "file" || step === "done") return null;
  return (
    <>
      <StepBars step={step} />
      {step === "columns" ? <ColumnsStep view={view} picture={picture} /> : null}
      {step === "names" ? <NamesStep view={view} picture={picture} /> : null}
      {step === "check" && picture.check ? (
        <CheckStep view={view} picture={picture} check={picture.check} />
      ) : null}
      {step === "rows" ? <LeftOutRows view={view} picture={picture} /> : null}
    </>
  );
}

function ImportOf({ businessId, doneHref }: { businessId: string; doneHref: string }) {
  const view = useImport(businessId);
  const past = usePastImports(businessId);
  const { step, saved } = view;
  const top = useRef<HTMLDivElement>(null);
  const lastStep = useRef(step);
  // A new step starts at its top, for the eye and for a screen reader.
  useEffect(() => {
    if (lastStep.current === step) return;
    lastStep.current = step;
    top.current?.focus();
    top.current?.scrollIntoView?.({ block: "start" });
  }, [step]);
  return (
    <div ref={top} tabIndex={-1} className="import-page">
      <Header view={view} />
      <div className="import-body">
        {step === "file" ? <StartStep view={view} /> : null}
        <Step view={view} />
        {step === "done" && saved && !past.undone ? (
          <DoneStep saved={saved} picture={view.picture} doneHref={doneHref} />
        ) : null}
        {step === "file" || step === "done" ? <YourImports past={past} /> : null}
      </div>
    </div>
  );
}

export function ImportPage() {
  const businesses = useBusinesses();
  const { businessId: wanted, from } = importSearch(
    useSearch({ strict: false }) as Record<string, unknown>,
  );
  // Display only: the API checks every call.
  const businessId =
    wanted && businesses[wanted]?.includes("import.run")
      ? wanted
      : firstBusinessWith(businesses, ["import.run"]);
  if (businessId === null) {
    return (
      <>
        <Header />
        <EmptyState icon="user" title={t("imports.noAccess")} body={t("imports.noAccessBody")} />
      </>
    );
  }
  const doneHref = from === "setup" ? `/setup/ready?businessId=${businessId}` : "/jobs";
  return <ImportOf key={businessId} businessId={businessId} doneHref={doneHref} />;
}
