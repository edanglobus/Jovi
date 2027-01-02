// The frame of My month, My week (B462) and the owner's Insights (B461): the way back, the title, the
// arrows, and the words that show while there is nothing to read.
import { Button, DateStepper, FormNote, NewGroups, space, TabPage } from "@jovi/ui";
import type { ReactNode } from "react";
import { ScrollView, StyleSheet } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useIsNewLook } from "../../appearance";
import { ReadNote } from "../../shell";
import type { failedBody, loadingBody, refusedBody } from "../own-pay";

type Waiting =
  | ReturnType<typeof loadingBody>
  | ReturnType<typeof failedBody>
  | ReturnType<typeof refusedBody>
  // No such person: only the way back is left.
  | { kind: "missing"; text: string };

export interface OwnPayStepper {
  /** `previous` and `next` are what to ask; null: the arrow is off. */
  steps: { label: string; previous: string | null; next: string | null };
  words: { back: string; forward: string };
  onStep: (to: string) => void;
}

interface OwnPayPageProps {
  title: string;
  back: { label: string; onPress: () => void };
  /** One line under the title. */
  subtitle?: string | null;
  /** Before the title: a person. */
  start?: ReactNode;
  /** After the title, when there are no arrows. */
  end?: ReactNode;
  /** The month or week between its arrows; null or left out: none. */
  stepper?: OwnPayStepper | null;
  /** Stays over what scrolls. */
  chips?: ReactNode;
  children: ReactNode;
}

export function OwnPayPage(props: OwnPayPageProps) {
  const { title, back, subtitle, start, end, stepper, chips, children } = props;
  const { top, bottom } = useSafeAreaInsets();
  const isNewLook = useIsNewLook();
  const page = (
    <TabPage
      title={title}
      back={back}
      {...(subtitle && { subtitle })}
      start={start}
      end={stepper ? <Stepper {...stepper} /> : end}
      topInset={top}
    >
      {chips}
      <ScrollView
        // Another month or week starts at its top.
        key={stepper?.steps.label}
        contentContainerStyle={[styles.content, { paddingBottom: bottom + space.xxl }]}
      >
        {children}
      </ScrollView>
    </TabPage>
  );
  return isNewLook ? <NewGroups>{page}</NewGroups> : page;
}

export function Stepper({ steps: { label, previous, next }, words, onStep }: OwnPayStepper) {
  return (
    <DateStepper
      title={label}
      back={{ label: words.back, ...(previous && { onPress: () => onStep(previous) }) }}
      forward={{ label: words.forward, ...(next && { onPress: () => onStep(next) }) }}
    />
  );
}

export function WaitingWords({
  body,
  isReading,
  onReadAgain,
}: {
  body: Waiting;
  isReading: boolean;
  onReadAgain: () => void;
}) {
  if (body.kind === "loading") return <ReadNote text={body.text} />;
  if (body.kind !== "failed") return <FormNote announce>{body.text}</FormNote>;
  return (
    <>
      <FormNote tone="error">{body.text}</FormNote>
      <Button variant="secondary" loading={isReading} onPress={onReadAgain}>
        {body.retry}
      </Button>
    </>
  );
}

const styles = StyleSheet.create({ content: { gap: space.lg } });
