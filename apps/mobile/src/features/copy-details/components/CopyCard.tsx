// Who to call and where to go, each row copied by a press, and all of the job at once (B772). On an app
// built before the clipboard the rows are only read.
import { typedPhone } from "@jovi/shared";
import { Button, GroupCard, InfoRow } from "@jovi/ui";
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
  const copyOf = (key: string, spoken: string, text: string) =>
    isOn
      ? {
          copy: {
            spoken,
            onPress: () => void copy(key, text),
            done: copied === key ? t("copy.copied") : null,
          },
        }
      : {};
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
      {address ? (
        <InfoRow
          icon="map"
          label={t("techJob.address")}
          value={address}
          {...copyOf("address", t("copy.address"), address)}
        />
      ) : null}
      {phone ? (
        <InfoRow
          icon="phone"
          label={t("copy.phone")}
          value={typedPhone(phone)}
          {...copyOf("phone", t("copy.phoneSpoken"), phone)}
        />
      ) : null}
    </GroupCard>
  );
}
