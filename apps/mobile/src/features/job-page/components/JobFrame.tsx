// The frame of a job's page in the new look (design/v4/servlex-look, 6-jobs and 9-tech): the way back, the title, four big
// buttons for the thumb, the parts of the page, and one button that floats at the bottom.
import { tokens } from "@jovi/shared";
import {
  type ActionTile,
  ActionTiles,
  FormNote,
  NewGroups,
  PageFooter,
  RowButton,
  Segmented,
  themed,
} from "@jovi/ui";
import type { ComponentProps, ReactElement, ReactNode } from "react";
import { ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { BackPage } from "../../shell";
import { type JobAction, JobMenu } from "./JobMenu";

export type JobTab = "job" | "money" | "parts" | "history";
const TABS = ["job", "money", "parts", "history"] as const;

type Props = {
  parent: ComponentProps<typeof BackPage>["parent"];
  title: string;
  subtitle?: string | undefined;
  /** Over the four buttons: what has to be seen first. */
  top?: ReactNode;
  /** Across from the way back: Edit, or the job's number. */
  edit?: { label: string; onPress: () => void } | null;
  number?: number;
  /** Behind three dots after that (B1028): Change tech, Cancel job. None: no dots. */
  more?: readonly JobAction[];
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
  top,
  edit,
  number,
  more = [],
  tiles,
  hasLinkFailed,
  tabs,
  footer,
  children,
}: Props) {
  const styles = useStyles();
  const { bottom } = useSafeAreaInsets();
  const first = edit ? (
    <RowButton aria-label={edit.label} onPress={edit.onPress}>
      {t("jobPage.edit")}
    </RowButton>
  ) : number === undefined ? undefined : (
    <Text style={styles.number}>{t("jobPage.number", { number })}</Text>
  );
  const end =
    more.length > 0 ? (
      <View style={styles.end}>
        {first}
        <JobMenu title={title} actions={more} />
      </View>
    ) : (
      first
    );
  return (
    <NewGroups>
      <BackPage
        parent={parent}
        title={title}
        {...(subtitle !== undefined && { subtitle })}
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
          {top}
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
  end: { flexDirection: "row", alignItems: "center", gap: tokens.space[2] },
  number: { ...tokens.text.body, color: colors.text.tertiary },
}));
