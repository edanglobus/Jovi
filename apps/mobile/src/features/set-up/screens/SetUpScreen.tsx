// Setup's first two steps on the phone (B473, design/v4/onboarding/phone-setup-1-trade.png and
// phone-setup-2-business.png): the trade, then the business. Today's Get started card has the rest.
import { BUSINESS_NAME_MAX_LENGTH } from "@jovi/shared";
import { GroupCard, Input, ListRow, PhoneInput } from "@jovi/ui";
import { Redirect } from "expo-router";
import { t } from "../../../i18n";
import { EditPage } from "../../shell";
import { ReceiptExample } from "../components/ReceiptExample";
import { useSetUp } from "../hooks/use-set-up";
import { exampleJob, STEPS, trades } from "../set-up";

export function SetUpScreen() {
  const { step, trade, form, errors, isSaving, type, ...setUp } = useSetUp();
  if (setUp.hasOne) return <Redirect href="/" />;
  const page = {
    back: { label: t("common.back"), onPress: setUp.back },
    steps: { label: t("setUp.step", { step, count: STEPS }), value: step, max: STEPS },
    problem: setUp.problem,
  };
  if (step === 1 || !trade) {
    return (
      <EditPage
        key="trade"
        {...page}
        title={t("setUp.trade.title")}
        why={t("setUp.trade.subtitle")}
        save={{ label: t("setUp.continue"), isSaving: false, onPress: setUp.toBusiness }}
      >
        <GroupCard role="radiogroup" aria-label={t("setUp.trade.title")}>
          {trades.map(({ key, name, icon }) => (
            <ListRow
              key={key}
              title={name}
              icon={icon}
              picked={key === trade}
              onPress={() => setUp.pickTrade(key)}
            />
          ))}
        </GroupCard>
      </EditPage>
    );
  }
  return (
    <EditPage
      key="business"
      {...page}
      title={t("setUp.business.title")}
      why={t("setUp.business.subtitle")}
      save={{ label: t("setUp.business.finish"), isSaving, onPress: setUp.save }}
    >
      <Input
        label={t("setUp.name")}
        value={form.name}
        maxLength={BUSINESS_NAME_MAX_LENGTH}
        autoCapitalize="words"
        autoComplete="organization"
        disabled={isSaving}
        onChangeText={(name) => type("name", name)}
        {...(errors.name && { error: errors.name })}
      />
      <PhoneInput
        label={t("setUp.phone")}
        hint={t("setUp.phoneHint")}
        value={form.phone}
        disabled={isSaving}
        onChangeText={(phone) => type("phone", phone)}
        {...(errors.phone && { error: errors.phone })}
      />
      <ReceiptExample name={form.name} phone={form.phone} job={exampleJob(trade)} />
    </EditPage>
  );
}
