// The picture beside setup step 4 (B472): how the example job is split. The money is the split rule's
// (`exampleSplit`), never worked out here.
import { EXAMPLE_JOB, exampleSplit } from "@jovi/shared";
import { t } from "../../../i18n";
import { EXAMPLE_WORDS, exampleShares } from "../../ui";

/** `percent` null: the owner works alone. */
export function SplitPreview({ percent }: { percent: number | null }) {
  const { techShare, businessKeeps } = exampleSplit(percent ?? 0);
  const { tech, business } = exampleShares(percent ?? 0);
  // With no tech all but the parts is the owner's.
  const afterParts = exampleShares(0).business;
  const parts = [
    {
      id: "parts",
      size: EXAMPLE_JOB.partsCents,
      label: t("setUpTechs.parts"),
      money: EXAMPLE_WORDS.parts,
    },
    ...(percent === null
      ? []
      : [
          {
            id: "tech",
            size: techShare,
            label: t("setUpTechs.tech", { percent, amount: afterParts }),
            money: tech,
          },
        ]),
    { id: "keep", size: businessKeeps, label: t("setUpTechs.keep"), money: business },
  ];
  return (
    <div className="setup-split">
      <p className="setup-split-note">{t("setUpTechs.example")}</p>
      <p className="setup-split-title">{t("setUpTechs.exampleJob", EXAMPLE_WORDS)}</p>
      <div className="setup-split-bar">
        {parts.map(({ id, size }) =>
          size > 0 ? <span key={id} data-part={id} style={{ flexGrow: size }} /> : null,
        )}
      </div>
      {parts.map(({ id, label, money }) => (
        <p key={id} className="setup-split-line" data-part={id}>
          <span>{label}</span> <strong>{money}</strong>
        </p>
      ))}
    </div>
  );
}
