// Who to call and where to go, each row copied by a press, and all of the job at once (B772). On an app
// built before the clipboard the rows are only read.
import { typedPhone } from "@jovi/shared";
import { Button, CopyRow, GroupCard, InfoRow, type InfoRowProps } from "@jovi/ui";
import { t } from "../../../i18n";
import { canCopy } from "../clipboard";
import { useCopy } from "../hooks/use-copy";

export function CopyCard({
  phone,
  address,
  all,
}: {
  /** E.164: copied as it is, so it can be called from any app. */
  phone: string | null | undefined;
  address: string | null | undefined;
  /** The job as text (`jobCopyText`). */
  all: string;
}) {
  const { copied, copy } = useCopy();
  if (!phone && !address) return null;
  const isOn = canCopy();
  const row = (key: string, spoken: string, text: string, words: InfoRowProps) =>
    isOn ? (
      <CopyRow
        {...words}
        spoken={spoken}
        onPress={() => void copy(key, text)}
        done={copied === key ? t("copy.copied") : null}
      />
    ) : (
      <InfoRow {...words} />
    );
  return (
    <GroupCard
      title={t("copy.title")}
      action={
        isOn ? (
          <Button
            variant="tertiary"
            size="sm"
            icon={copied === "all" ? "check" : "copy"}
            aria-label={t("copy.allSpoken")}
            onPress={() => void copy("all", all)}
          >
            {t(copied === "all" ? "copy.copied" : "copy.all")}
          </Button>
        ) : undefined
      }
    >
      {address
        ? row("address", t("copy.address"), address, {
            icon: "map",
            label: t("techJob.address"),
            value: address,
          })
        : null}
      {phone
        ? row("phone", t("copy.phoneSpoken"), phone, {
            icon: "phone",
            label: t("copy.phone"),
            value: typedPhone(phone),
          })
        : null}
    </GroupCard>
  );
}
