// Setup step 1 (B322, design v4/onboarding/web-setup-1-trade): the kind of work, by the job list it
// brings. Nothing is saved here.
import { type TradePackKey, tradePackKeys, tradePacks } from "@jovi/shared";
import {
  type ChoiceTile,
  ChoiceTiles,
  Icon,
  JobTypeIcon,
  type JobTypeIconName,
  PhoneFrame,
} from "@jovi/ui/web";
import { t } from "../../../i18n";
import { SetupPage } from "./SetupPage";

/** As many job types as the phone shows. */
const SHOWN = 7;

const TILES: ChoiceTile<TradePackKey>[] = tradePackKeys.map((key) => ({
  value: key,
  label: tradePacks[key].name,
  icon: <JobTypeIcon name={tradePacks[key].icon as JobTypeIconName} size={24} />,
}));

function JobList({ trade }: { trade: TradePackKey | null }) {
  if (trade && tradePacks[trade].jobTypes.length === 0) {
    return <p className="setup-phone-card setup-phone-empty">{t("setUp.trade.addOwn")}</p>;
  }
  const names = trade ? tradePacks[trade].jobTypes.map((one) => one.name) : [];
  return (
    <div className="setup-phone-card">
      {Array.from({ length: SHOWN }, (_, index) => names[index]).map((name, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: the gray lines have no name
        <div key={index} className="setup-phone-line">
          {name ? (
            <>
              <span>{name}</span>
              <Icon name="chevron-forward" size={16} />
            </>
          ) : (
            <i />
          )}
        </div>
      ))}
    </div>
  );
}

export function TradeStep({
  trade,
  isMissing,
  onPick,
  onContinue,
}: {
  trade: TradePackKey | null;
  isMissing: boolean;
  onPick: (trade: TradePackKey) => void;
  onContinue: () => void;
}) {
  return (
    <SetupPage
      step={1}
      title={t("setUp.trade.title")}
      subtitle={t("setUp.trade.subtitle")}
      previewTitle={t("setUp.trade.preview")}
      preview={
        <PhoneFrame>
          <p className="setup-phone-title">{t("newJob.title")}</p>
          <p className="setup-phone-note">{t("setUp.trade.newJobNote")}</p>
          <JobList trade={trade} />
        </PhoneFrame>
      }
      onContinue={onContinue}
    >
      <ChoiceTiles
        label={t("setUp.trade.title")}
        choices={TILES}
        picked={trade}
        onPick={onPick}
        error={isMissing ? t("setUp.trade.missing") : undefined}
      />
    </SetupPage>
  );
}
