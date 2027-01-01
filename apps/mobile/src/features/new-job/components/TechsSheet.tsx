// All techs (B858), for a team too long for the page: a search, then free, busy and off. The picks are the
// page's own, so closing it loses nothing.
import { MAX_OFFERED_TECHS, type TechState } from "@jovi/shared";
import { Button, FormNote, GroupCard, Input, ListRow, SheetPage } from "@jovi/ui";
import { useState } from "react";
import { Modal } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import type { NewJobForm } from "../hooks/use-new-job";
import type { TechRow, Who, WhoCard } from "../who";

type Props = {
  rows: readonly TechRow[];
  onTap: NewJobForm["tapTech"];
  /** In the new look this sheet has every choice: everyone free, me and nobody yet too (B956). */
  choices?: WhoCard | null;
  onChoose?: (who: Who) => void;
  onClose: () => void;
};

export function TechsSheet({ open, ...list }: Props & { open: boolean }) {
  if (!open) return null;
  return (
    <Modal animationType="slide" presentationStyle="pageSheet" onRequestClose={list.onClose}>
      <Techs {...list} />
    </Modal>
  );
}

const GROUPS: readonly TechState[] = ["free", "unknown", "busy", "off"];

/** A team this small is seen at once. */
const SEARCHED_FROM = 7;

function Techs({ rows, onTap, choices, onChoose, onClose }: Props) {
  const { bottom } = useSafeAreaInsets();
  const [typed, setTyped] = useState("");
  const wanted = typed.trim().toLowerCase();
  const found = rows.filter(({ tech }) => tech.name.toLowerCase().includes(wanted));
  const count = rows.filter(({ picked }) => picked).length;
  return (
    <SheetPage
      title={choices ? t("newJob.whoGoes") : t("newJob.who.allTechs", { count: rows.length })}
      ground="page"
      footer={
        <>
          {count >= MAX_OFFERED_TECHS ? (
            <FormNote announce>{t("newJob.who.most", { count: MAX_OFFERED_TECHS })}</FormNote>
          ) : null}
          <Button onPress={onClose}>
            {count > 1 ? t("newJob.who.pickedCount", { count }) : t("newJob.done")}
          </Button>
        </>
      }
      bottomInset={bottom}
    >
      {choices && onChoose ? <Choices card={choices} onChoose={onChoose} /> : null}
      {choices && rows.length < SEARCHED_FROM ? null : (
        <Input
          label={t("newJob.who.find")}
          hideLabel
          icon="search"
          placeholder={t("newJob.who.find")}
          value={typed}
          onChangeText={setTyped}
          autoCorrect={false}
          autoComplete="off"
        />
      )}
      {wanted !== "" && found.length === 0 ? (
        <FormNote announce>{t("newJob.who.nobodyCalled", { name: typed.trim() })}</FormNote>
      ) : null}
      {GROUPS.map((state) => {
        const group = found.filter((row) => row.state === state);
        if (group.length === 0) return null;
        return (
          <GroupCard
            key={state}
            title={t(`newJob.who.group.${state}`)}
            count={state === "off" ? t("newJob.who.oneAtATime") : String(group.length)}
          >
            {group.map((row) => (
              <TechListRow key={row.tech.id} row={row} onTap={onTap} />
            ))}
          </GroupCard>
        );
      })}
    </SheetPage>
  );
}

/** Nobody by name: everyone free, the person, or nobody yet. */
function Choices({
  card: { everyone, others, isAlone },
  onChoose,
}: {
  card: WhoCard;
  onChoose: (who: Who) => void;
}) {
  return (
    <>
      <GroupCard>
        {everyone ? (
          <ListRow
            title={everyone.title}
            line={everyone.line}
            {...(everyone.picked !== null && {
              picked: everyone.picked,
              onPress: () => onChoose("all"),
            })}
          />
        ) : null}
        {others.map(({ value, label, picked }) => (
          <ListRow key={value} title={label} picked={picked} onPress={() => onChoose(value)} />
        ))}
      </GroupCard>
      {isAlone ? <FormNote>{t("newJob.who.alone")}</FormNote> : null}
    </>
  );
}

/** One tech, on the page and in the list. */
export function TechListRow({ row, onTap }: { row: TechRow; onTap: Props["onTap"] }) {
  const { tech, line, state, picked } = row;
  return (
    <ListRow
      avatar={tech.name}
      title={tech.name}
      {...(line !== null && { line })}
      tone={state === "busy" ? "warning" : "neutral"}
      checked={picked}
      onPress={() => onTap(tech)}
    />
  );
}
