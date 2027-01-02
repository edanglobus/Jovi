// The first steps in the new look (B937, design/v4/servlex-look/11-empty-and-error.webp): on a day with nothing else the
// blue card and the mascot come first. Once there is a job the steps are one line (B1015).
import type { GetStartedStepKey } from "@jovi/shared";
import {
  Button,
  DayCard,
  FormNote,
  GroupCard,
  Icon,
  ListRow,
  NewGroups,
  space,
  TextLink,
  themed,
  useColors,
  useRoomy,
} from "@jovi/ui";
import { type Href, router } from "expo-router";
import { useState } from "react";
import { Text, View } from "react-native";
import { t } from "../../../i18n";
import { Mascot } from "../../brand";
import { firstSteps, type getStartedView } from "../get-started";

type Steps = ReturnType<typeof firstSteps>;
type Props = {
  card: NonNullable<ReturnType<typeof getStartedView>>;
  /** Nothing else is on the page yet: who it is. Null: a day that has jobs. */
  welcome: { name: string | null } | null;
  failed: string | null;
  onHide: (() => void) | null;
  onOpenStep: (key: GetStartedStepKey) => void;
};

const MASCOT = 112;

export function FirstSteps({ card, welcome, failed, onHide, onOpenStep }: Props) {
  const styles = useStyles();
  const steps = firstSteps(card);
  const [showsAll, setShowsAll] = useState(false);
  const note = failed ? <FormNote tone="error">{failed}</FormNote> : null;
  if (!welcome && !showsAll) {
    return (
      <NewGroups>
        <View style={styles.steps}>
          <GroupCard>
            <OneLine steps={steps} onShowAll={() => setShowsAll(true)} onOpenStep={onOpenStep} />
          </GroupCard>
          {note}
        </View>
      </NewGroups>
    );
  }
  return (
    <NewGroups>
      <View style={styles.page}>
        {welcome ? <Welcome name={welcome.name} steps={steps} spoken={card.line} /> : null}
        <View style={styles.steps}>
          <GroupCard
            title={t("firstDay.steps")}
            action={
              onHide ? (
                <TextLink aria-label={card.hideLabel} onPress={onHide}>
                  {t("firstDay.hide")}
                </TextLink>
              ) : undefined
            }
          >
            {steps.rows.map((row) => (
              <Step key={row.key} row={row} onOpen={() => onOpenStep(row.key)} />
            ))}
          </GroupCard>
          {note}
          {steps.hasOldJobs ? <FormNote>{t("firstDay.excel")}</FormNote> : null}
        </View>
      </View>
    </NewGroups>
  );
}

/** How many are done and what is next. The words show them all, with Hide. */
function OneLine({
  steps: { progress, next },
  onShowAll,
  onOpenStep,
}: {
  steps: Steps;
  onShowAll: () => void;
  onOpenStep: Props["onOpenStep"];
}) {
  return (
    <ListRow
      title={t("firstDay.done", progress)}
      {...(next && { line: next.line })}
      isInPlace
      onPress={onShowAll}
      end={
        next ? (
          <Button
            variant="soft"
            size="sm"
            aria-label={t("getStarted.startStep", { title: next.title })}
            onPress={() => {
              onOpenStep(next.key);
              router.push(next.href as Href);
            }}
          >
            {t("firstDay.open")}
          </Button>
        ) : undefined
      }
    />
  );
}

function Welcome({ name, steps, spoken }: { name: string | null; steps: Steps; spoken: string }) {
  const styles = useStyles();
  const roomy = useRoomy();
  const count = steps.toDo;
  return (
    <>
      <DayCard
        progress={{ ...steps.progress, label: spoken }}
        title={t("firstDay.ready")}
        line={t("firstDay.left", { count })}
      />
      <View style={roomy ? styles.row : styles.column}>
        <View accessible style={roomy ? styles.words : undefined}>
          <Text style={styles.title}>
            {name ? t("firstDay.welcomeName", { name }) : t("firstDay.welcome")}
          </Text>
          <Text style={styles.line}>{t("firstDay.mascot", { count })}</Text>
        </View>
        <Mascot pose="wave" size={MASCOT} />
      </View>
    </>
  );
}

function Step({
  row: { title, line, done, label, go },
  onOpen,
}: {
  row: Steps["rows"][number];
  onOpen: () => void;
}) {
  if (done) {
    return (
      <View accessible aria-label={label}>
        <ListRow title={title} end={<Done />} />
      </View>
    );
  }
  return (
    <ListRow
      title={title}
      {...(line && { line })}
      end={
        go ? (
          <Button
            variant="soft"
            size="sm"
            aria-label={t("getStarted.startStep", { title })}
            onPress={() => {
              onOpen();
              router.push(go.href as Href);
            }}
          >
            {go.text}
          </Button>
        ) : undefined
      }
    />
  );
}

function Done() {
  const { text } = useColors();
  const styles = useStyles();
  return (
    <View style={styles.done} aria-hidden>
      <Icon name="check" size={16} color={text.onAction} />
    </View>
  );
}

const useStyles = themed((colors) => ({
  page: { gap: space.xl },
  steps: { gap: space.md },
  row: { flexDirection: "row", alignItems: "center", gap: space.md, paddingHorizontal: 4 },
  column: { gap: space.md, paddingHorizontal: 4 },
  words: { flex: 1, gap: 2 },
  done: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.step.done,
  },
  title: { fontSize: 22, lineHeight: 28, fontWeight: "700", color: colors.text.primary },
  line: { fontSize: 16, lineHeight: 22, color: colors.text.secondary },
}));
