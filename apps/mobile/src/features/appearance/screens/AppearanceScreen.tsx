import { BACKGROUND_CHOICES, LOOK_CHOICES, streetScene } from "@jovi/shared";
import {
  Card,
  DetailPage,
  FormNote,
  PagePicture,
  PageSection,
  PictureChoices,
  useLook,
} from "@jovi/ui";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { SmallMascotStreet } from "../../brand";
import { backOr } from "../../shell";
import {
  backgroundStore,
  lookStore,
  useBackgroundChoice,
  useLookChoice,
} from "../appearance-store";
import { backgroundWords, lookWords } from "../words";

/** The small street is the morning's: the one most people see first. */
const MORNING_HOUR = 9;

/** Me > Appearance (design/v4/backgrounds/phone-appearance.png). A press is on at once: no Save. */
export function AppearanceScreen() {
  const insets = useSafeAreaInsets();
  const look = useLook();
  const { sky } = streetScene({ look, hour: MORNING_HOUR, jobs: null });
  return (
    <DetailPage
      title={t("appearance.title")}
      backLabel={t("tabs.me")}
      onBack={() => backOr("/me")}
      insets={insets}
    >
      <PageSection title={t("appearance.look")}>
        <Card>
          <PictureChoices
            label={t("appearance.look")}
            choices={LOOK_CHOICES.map((value) => ({
              value,
              label: lookWords[value],
              picture: <PagePicture look={value} background="clean" />,
            }))}
            picked={useLookChoice()}
            onPick={lookStore.pick}
          />
        </Card>
      </PageSection>
      <PageSection title={t("appearance.background")}>
        <Card>
          <PictureChoices
            label={t("appearance.background")}
            choices={BACKGROUND_CHOICES.map((value) => ({
              value,
              label: backgroundWords[value],
              picture: (
                <PagePicture
                  look={look}
                  background={value}
                  scene={value === "street" ? <SmallMascotStreet sky={sky} pose="wave" /> : null}
                />
              ),
            }))}
            picked={useBackgroundChoice()}
            onPick={backgroundStore.pick}
          />
        </Card>
      </PageSection>
      <FormNote>{t("appearance.onlyYou")}</FormNote>
    </DetailPage>
  );
}
