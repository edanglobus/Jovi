import {
  BACKGROUND_GROUPS,
  type BackgroundChoice,
  CLOCK_CHOICES,
  LOOK_CHOICES,
  sceneOf,
  streetScene,
} from "@jovi/shared";
import {
  Card,
  DetailPage,
  FormNote,
  NewGroups,
  PagePicture,
  PageSection,
  PictureChoices,
  useLook,
} from "@jovi/ui";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { MascotStreet, Scene } from "../../brand";
import {
  backgroundStore,
  clockStore,
  lookStore,
  useBackgroundChoice,
  useClockChoice,
  useLookChoice,
} from "../appearance-store";
import { ClockPicture } from "../components/ClockPicture";
import { NewLookCard } from "../components/NewLookCard";
import { hasNewLookChoice, useIsNewLook } from "../new-look";
import { backgroundWords, clockWords, lookWords } from "../words";

/** The small street is the morning's: the one most people see first. */
const MORNING_HOUR = 9;
/** A day under way, so a small scene shows what changes with it. */
const PART_CLOSED = 0.5;
/** The ground on a small page: as much of it as behind the tab bar on a real one. */
const FOOT = 14;

/** Me > Appearance (design/v4/backgrounds/phone-appearance.png). A press is on at once: no Save. */
export function AppearanceScreen({ onBack }: { onBack: () => void }) {
  const insets = useSafeAreaInsets();
  const look = useLook();
  const isNewLook = useIsNewLook();
  return (
    <NewGroups isOn={isNewLook}>
      <DetailPage
        title={t(isNewLook ? "me.look.appearance" : "appearance.title")}
        line={t("me.look.onlyYou")}
        backLabel={t("tabs.me")}
        onBack={onBack}
        insets={insets}
      >
        {hasNewLookChoice ? <NewLookCard /> : null}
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
        <PageSection title={t("appearance.clock")}>
          <Card>
            <PictureChoices
              label={t("appearance.clock")}
              choices={CLOCK_CHOICES.map((value) => ({
                value,
                label: clockWords[value],
                picture: <ClockPicture clock={value} />,
              }))}
              picked={useClockChoice()}
              onPick={clockStore.pick}
            />
          </Card>
        </PageSection>
        <PageSection title={t("appearance.background")}>
          <Card>
            <PictureChoices
              label={t("appearance.background")}
              groups={BACKGROUND_GROUPS.map(({ group, choices }) => ({
                title: t(`appearance.backgrounds.${group}`),
                choices: choices.map((value) => ({
                  value,
                  label: backgroundWords[value],
                  picture: (
                    <PagePicture
                      look={look}
                      background={value}
                      scene={<SmallPicture of={value} />}
                    />
                  ),
                })),
              }))}
              picked={useBackgroundChoice()}
              onPick={backgroundStore.pick}
            />
          </Card>
        </PageSection>
        <FormNote>{t(isNewLook ? "me.look.background" : "appearance.onlyYou")}</FormNote>
      </DetailPage>
    </NewGroups>
  );
}

/** What this background has behind a page, small. A color alone has nothing. */
function SmallPicture({ of }: { of: BackgroundChoice }) {
  const look = useLook();
  if (of === "street") {
    const { sky } = streetScene({ look, hour: MORNING_HOUR, jobs: null });
    return <MascotStreet sky={sky} pose="wave" foot={FOOT} />;
  }
  const scene = sceneOf(of);
  return scene ? (
    <Scene scene={scene} look={look} share={PART_CLOSED} hasMascot size="narrow" foot={FOOT} />
  ) : null;
}
