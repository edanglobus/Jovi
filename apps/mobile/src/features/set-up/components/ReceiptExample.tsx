// How the name and phone look to a customer, while they are typed (design/v4/onboarding,
// phone-setup-2-business.png).
import { GroupCard, ListRow } from "@jovi/ui";
import { t } from "../../../i18n";

type Props = { name: string; phone: string; job: string | undefined };

export function ReceiptExample({ name, phone, job }: Props) {
  const shown = name.trim() || t("setUp.receipt.name");
  return (
    <GroupCard title={t("setUp.receipt")}>
      <ListRow avatar={shown} title={shown} {...(phone && { line: phone })} />
      {job ? <ListRow title={t("setUp.receipt.job")} value={job} /> : null}
    </GroupCard>
  );
}
