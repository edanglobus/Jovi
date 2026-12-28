// The frame of a job's page in the new look (design/v4/servlex-look, 6-jobs and 9-tech): the way back, the title, four big
// buttons for the thumb, the parts of the page, and one button that floats at the bottom.
import { tokens } from "@jovi/shared";
import {
  type ActionTile,
  ActionTiles,
  FormNote,
  NewGroups,
  PageFooter,
  Segmented,
  TextLink,
  themed,
} from "@jovi/ui";
import type { ComponentProps, ReactElement, ReactNode } from "react";
import { ScrollView, Text } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { BackPage } from "../../shell";

export type JobTab = "job" | "money" | "parts" | "history";
const TABS = ["job", "money", "parts", "history"] as const;

type Props = {
  parent: ComponentProps<typeof BackPage>["parent"];
  title: string;
  subtitle?: string | undefined;
  /** Red: the tech should be there by now. */
  isLate?: boolean;
  /** Across from the way back: Edit, or the job's number. */
  edit?: { label: string; onPress: () => void } | null;
  number?: number;
  tiles: readonly ActionTile[];
  /** A tile opened nothing: the phone has no app for it. */
  hasLinkFailed: boolean;
  /** Left out: the page has no parts, as a tech's. */
  tabs?: { open: JobTab; onOpen: (tab: JobTab) => void };
  footer?: ReactElement | undefined;
  children: ReactNode;
};

export function JobFrame({
  parent,
  title,
  subtitle,
  isLate = false,
  edit,
  number,
  tiles,
  hasLinkFailed,
  tabs,
  footer,
  children,
}: Props) {
  const styles = useStyles();
  const { bottom } = useSafeAreaInsets();
  const end = edit ? (
    <TextLink aria-label={edit.label} onPress={edit.onPress}>
      {t("jobPage.edit")}
    </TextLink>
  ) : number === undefined ? undefined : (
    <Text style={styles.number}>{t("jobPage.number", { number })}</Text>
  );
  return (
    <NewGroups>
      <BackPage
        parent={parent}
        title={title}
        {...(subtitle !== undefined && { subtitle })}
        isSubtitleLate={isLate}
        backEnd={end}
        footer={
          footer ? (
            <PageFooter isFloating bottomInset={bottom}>
              {footer}
            </PageFooter>
          ) : undefined
        }
      >
        <ScrollView
          style={styles.fill}
          contentContainerStyle={[
            styles.content,
            // Room for what fades under the floating button.
            { paddingBottom: footer ? tokens.space[6] : bottom + tokens.space[6] },
          ]}
        >
          <ActionTiles actions={tiles} />
          {hasLinkFailed ? <FormNote tone="error">{t("techJob.linkFailed")}</FormNote> : null}
          {tabs ? (
            <Segmented
              isRound
              label={t("jobPage.tabs")}
              options={TABS.map((value) => ({ value, label: t(`jobPage.tab.${value}`) }))}
              value={tabs.open}
              onValueChange={tabs.onOpen}
            />
          ) : null}
          {children}
        </ScrollView>
      </BackPage>
    </NewGroups>
  );
}

const useStyles = themed((colors) => ({
  fill: { flex: 1 },
  content: { gap: tokens.space[3] },
  number: { ...tokens.text.body, color: colors.text.tertiary },
}));
