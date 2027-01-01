// What waits on this phone, on Today in the new look (B958, design/v4/servlex-look): one list with a clock on each, and
// Try again on what the API refused. A press on one of those says why, and can take it off this phone.
import { tokens } from "@jovi/shared";
import { Button, Dialog, FormNote, JobRow, StepGroup } from "@jovi/ui";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { t } from "../../../i18n";
import { dismissAction } from "../close-outbox";
import { sendRound, type useCloseOutbox } from "../hooks/use-close-outbox";
import { type WaitRow, type WaitsOf, waitRows } from "../waits";

type Props = {
  saved: NonNullable<ReturnType<typeof useCloseOutbox>>;
  of: WaitsOf;
};

export function WaitsGroup({ saved: { outbox, items, broken }, of }: Props) {
  const queryClient = useQueryClient();
  const [asked, setAsked] = useState<WaitRow | null>(null);
  const rows = waitRows(items, of);
  if (rows.length + broken === 0) return null;
  const waiting = rows.filter(({ refused }) => !refused).length;
  // A failed write keeps it listed, to press again; reporting waits on Sentry (ADR 0005).
  const tryAgain = ({ actions }: WaitRow) =>
    void outbox
      .tryAgain(actions.map(({ key }) => key))
      .then(() => sendRound(outbox, queryClient))
      .catch(() => undefined);
  const remove = async ({ actions }: WaitRow) => {
    for (const action of actions) await dismissAction(outbox, outbox.device, action);
  };
  const close = () => setAsked(null);
  return (
    <View style={styles.box} role={waiting < rows.length || broken > 0 ? "alert" : undefined}>
      {rows.length > 0 ? (
        <StepGroup
          title={t(waiting > 0 ? "waits.title" : "waits.refusedTitle")}
          color={waiting > 0 ? undefined : "late"}
          end={String(rows.length)}
        >
          {rows.map((row) => (
            <Row
              key={row.id}
              row={row}
              isTitled={waiting === 0}
              onAsk={() => setAsked(row)}
              onTryAgain={() => tryAgain(row)}
            />
          ))}
        </StepGroup>
      ) : null}
      {waiting > 0 ? (
        <View style={styles.note}>
          <FormNote>{t("waits.stay")}</FormNote>
        </View>
      ) : null}
      {broken > 0 ? (
        <>
          <FormNote tone="error">{t("outbox.broken", { count: broken })}</FormNote>
          <Button
            variant="tertiary"
            onPress={() => void outbox.dropBroken().catch(() => undefined)}
          >
            {t("outbox.dismiss")}
          </Button>
        </>
      ) : null}
      <Dialog
        visible={asked !== null}
        title={t("waits.ask", { title: asked?.title ?? "" })}
        body={asked?.refused?.reason ?? ""}
        main={{
          label: t("waits.tryAgain"),
          onPress: () => {
            if (asked) tryAgain(asked);
            close();
          },
        }}
        second={{
          label: t("waits.delete"),
          danger: true,
          onPress: () => {
            if (asked) void remove(asked).catch(() => undefined);
            close();
          },
        }}
        onClose={close}
      />
    </View>
  );
}

function Row({
  row: { title, line, refused },
  isTitled,
  onAsk,
  onTryAgain,
}: {
  row: WaitRow;
  /** The title of the list says already that they didn't go out. */
  isTitled: boolean;
  onAsk: () => void;
  onTryAgain: () => void;
}) {
  if (!refused) return <JobRow title={title} line={line} end={{ icon: "clock" }} />;
  return (
    <JobRow
      title={title}
      line={isTitled ? refused.reason : t("waits.refusedTitle")}
      lineColor={isTitled ? undefined : "late"}
      onPress={onAsk}
      action={{
        label: t("waits.tryAgain"),
        spoken: t("waits.tryAgainFor", { title }),
        onPress: onTryAgain,
      }}
    />
  );
}

const styles = StyleSheet.create({
  box: { gap: tokens.space[2] },
  // As the title of the list.
  note: { paddingHorizontal: tokens.space[1] },
});
