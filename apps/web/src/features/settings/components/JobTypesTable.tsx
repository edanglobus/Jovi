// The table of Settings, Job types (B475, design v4/onboarding/web-settings-job-types); cards under 900 px.
import type { JobType } from "@jovi/shared";
import { Button, DataTable, type DataTableColumn, EmptyState, Icon, TextLink } from "@jovi/ui/web";
import type { ReactNode } from "react";
import { t } from "../../../i18n";
import { useIsNewLook } from "../../new-look";
import { usualPrice } from "../../ui";
import type { JobTypesReads } from "../hooks/use-job-types";
import { cardShareText, type Share, shareText } from "../job-types";

type Open = (jobType: JobType, startsAtPrice?: boolean) => void;

function Price({ jobType, onOpen }: { jobType: JobType; onOpen: Open }) {
  const price = usualPrice(jobType);
  if (price !== null) return <span className="job-types-price">{price}</span>;
  return (
    <TextLink
      className="job-types-price"
      aria-label={t("settings.jobTypes.addPriceTo", { name: jobType.name })}
      onClick={({ currentTarget }) => {
        // This link goes away with the price: the focus comes back to the row.
        currentTarget.closest("tr, li")?.querySelector("button")?.focus({ preventScroll: true });
        onOpen(jobType, true);
      }}
    >
      {t("settings.jobTypes.addPrice")}
    </TextLink>
  );
}

/** In the new look the usual share is said once, under the cards. */
const cardNote = (share: Share, isNewLook: boolean) =>
  isNewLook && share.kind === "default" ? undefined : cardShareText(share);

/** The last cell: the arrow says the row opens. */
function LastCell({ children }: { children: ReactNode }) {
  return (
    <span className="job-types-last">
      <span>{children}</span>
      <Icon name="chevron-forward" size={18} />
    </span>
  );
}

function columnsOf(reads: JobTypesReads, seesShare: boolean, onOpen: Open, isNewLook: boolean) {
  const price = (jobType: JobType) => <Price jobType={jobType} onOpen={onOpen} />;
  const columns: DataTableColumn<JobType>[] = [
    {
      id: "name",
      header: t("settings.jobTypes.name"),
      cell: ({ name }) => <span className="job-types-name">{name}</span>,
    },
    {
      id: "price",
      header: t("settings.jobTypes.price"),
      cell: (jobType) => (seesShare ? price(jobType) : <LastCell>{price(jobType)}</LastCell>),
    },
  ];
  if (seesShare) {
    columns.push({
      id: "share",
      header: t("settings.jobTypes.share"),
      cell: (jobType) => {
        const share = reads.shareOf(jobType);
        const { top, bottom } = shareText(share);
        // The usual share is said once, under the table; only an own one is named.
        const isSaid = bottom !== undefined && !(isNewLook && share.kind === "default");
        return (
          <LastCell>
            <span className={bottom === undefined ? "job-types-calm" : "job-types-price"}>
              {top}
            </span>
            {!isSaid ? null : (
              <>
                {" "}
                <span className="job-types-kind">{bottom}</span>
              </>
            )}
          </LastCell>
        );
      },
    });
  }
  return columns;
}

export function JobTypesTable({
  jobTypes,
  reads,
  seesShare,
  openKey,
  addButtonId,
  onAdd,
  onOpen,
}: {
  jobTypes: JobType[];
  reads: JobTypesReads;
  seesShare: boolean;
  /** The row in the panel. */
  openKey: string | undefined;
  addButtonId: string;
  onAdd: () => void;
  onOpen: Open;
}) {
  const isNewLook = useIsNewLook();
  const usual = jobTypes.map(reads.shareOf).find(({ kind }) => kind === "default");
  return (
    <section aria-labelledby="job-types-title" className="job-types">
      <div className="job-types-head">
        <div>
          <h2 id="job-types-title">{t("settings.jobTypes.title")}</h2>
          <p>{t("settings.jobTypes.note")}</p>
        </div>
        <Button
          id={addButtonId}
          variant={isNewLook ? "soft" : "primary"}
          icon="plus"
          onClick={onAdd}
        >
          {t("settings.jobTypes.add")}
        </Button>
      </div>
      <DataTable
        className="job-types-table"
        label={t("settings.jobTypes.title")}
        columns={columnsOf(reads, seesShare, onOpen, isNewLook)}
        rows={jobTypes}
        // Not the id: an edit can answer a new one, and the row keeps the focus.
        rowId={({ key }) => key}
        rowOpen={{
          label: ({ name }) => t("settings.jobTypes.open", { name }),
          onOpen: (jobType) => onOpen(jobType),
          openId: openKey,
        }}
        card={(jobType) => ({
          start: <span className="job-types-name">{jobType.name}</span>,
          end: <Price jobType={jobType} onOpen={onOpen} />,
          note: seesShare ? cardNote(reads.shareOf(jobType), isNewLook) : undefined,
        })}
        empty={
          <EmptyState title={t("settings.jobTypes.none")} body={t("settings.jobTypes.noneBody")} />
        }
      />
      {seesShare && jobTypes.length > 0 ? (
        <p className="job-types-foot">
          {usual && "percent" in usual && usual.percent !== undefined
            ? t("settings.jobTypes.setSharesKeep", { percent: usual.percent })
            : t("settings.share.unknown")}
        </p>
      ) : null}
    </section>
  );
}
