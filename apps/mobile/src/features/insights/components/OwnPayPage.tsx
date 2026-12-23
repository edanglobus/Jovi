// The frame of My month and My week (B462): the way back, the title, the arrows, and the words that
// show while there is nothing to read.
import { Button, DateStepper, FormNote, space, TabPage } from "@jovi/ui";
import type { ReactNode } from "react";
import { ScrollView, StyleSheet } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { failedBody, loadingBody, refusedBody } from "../own-pay";

type Waiting =
  | ReturnType<typeof loadingBody>
  | ReturnType<typeof failedBody>
  | ReturnType<typeof refusedBody>;

interface OwnPayPageProps {
  title: string;
  back: { label: string; onPress: () => void };
  /** `previous` and `next` are what to ask; null: the arrow is off. */
  steps: { label: string; previous: string | null; next: string | null };
  words: { back: string; forward: string };
  onStep: (to: string) => void;
  /** Stays over what scrolls. */
  chips?: ReactNode;
  children: ReactNode;
}

export function OwnPayPage(props: OwnPayPageProps) {
  const { title, back, steps, words, onStep, chips, children } = props;
  const { top, bottom } = useSafeAreaInsets();
  const { label, previous, next } = steps;
  return (
    <TabPage
      title={title}
      back={back}
      end={
        <DateStepper
          title={label}
          back={{ label: words.back, ...(previous && { onPress: () => onStep(previous) }) }}
          forward={{ label: words.forward, ...(next && { onPress: () => onStep(next) }) }}
        />
      }
      topInset={top}
    >
      {chips}
      <ScrollView
        // Another month or week starts at its top.
        key={label}
        contentContainerStyle={[styles.content, { paddingBottom: bottom + space.xxl }]}
      >
        {children}
      </ScrollView>
    </TabPage>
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
