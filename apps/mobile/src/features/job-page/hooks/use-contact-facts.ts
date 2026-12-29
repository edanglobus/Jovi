// The address and the phone as rows a press copies (B788), and all of the job at once. On an app built before the
// clipboard they are only read.
import { typedPhone } from "@jovi/shared";
import type { FactRow } from "@jovi/ui";
import { t } from "../../../i18n";
import { canCopy, useCopy } from "../../copy-details";

export function useContactFacts({
  phone,
  address,
  all,
}: {
  phone: string | null | undefined;
  address: string | null | undefined;
  /** The job as text (`jobCopyText`); null: nothing to copy. */
  all: string | null;
}) {
  const { copied, copy } = useCopy();
  const isOn = canCopy();
  const copyOf = (key: string, spoken: string, text: string): Pick<FactRow, "copy"> =>
    isOn
      ? {
          copy: {
            spoken,
            done: copied === key ? t("copy.copied") : null,
            onPress: () => void copy(key, text),
          },
        }
      : {};
  const rows: FactRow[] = [];
  if (address) {
    rows.push({
      key: "address",
      label: t("techJob.address"),
      value: address,
      ...copyOf("address", t("copy.address"), address),
    });
  }
  if (phone) {
    rows.push({
      key: "phone",
      label: t("jobPage.phone"),
      value: typedPhone(phone),
      // E.164: it can be called from any app.
      ...copyOf("phone", t("copy.phoneSpoken"), phone),
    });
  }
  return {
    rows,
    copyAll:
      isOn && all !== null && rows.length > 0
        ? {
            label: t(copied === "all" ? "copy.copied" : "copy.all"),
            isDone: copied === "all",
            onPress: () => void copy("all", all),
          }
        : null,
  };
}
