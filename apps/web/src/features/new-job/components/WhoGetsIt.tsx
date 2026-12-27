// Who gets it (design/v4/new-job-any-order/web.png): everyone free, each tech, or nobody yet, and on the band
// what the choice does. Hidden without `job.assign`. Rules: ../who.ts
import { MAX_OFFERED_TECHS, type TechState, techsOnPage } from "@jovi/shared";
import {
  Button,
  DrawerNote,
  Input,
  PickCard,
  PickPart,
  type PickRow,
  PickRows,
  PickScroll,
  TextLink,
} from "@jovi/ui/web";
import { useState } from "react";
import { t } from "../../../i18n";
import type { NewJobForm } from "../hooks/use-new-job";
import { type EveryoneRow, type TechRow, type Who, withWho } from "../who";

const rowOf = ({ tech, line, state, picked }: TechRow): PickRow => ({
  id: tech.id,
  title: tech.name,
  line,
  tone: state === "busy" ? "warning" : "neutral",
  checked: picked,
});

type Rows = { rows: readonly TechRow[]; onPress: (id: string) => void };

const GROUPS: readonly TechState[] = ["free", "unknown", "busy", "off"];

/** Every tech of a long list: a search, then free, busy and off. */
function AllTechs({ rows, onPress, onLess }: Rows & { onLess: () => void }) {
  const [typed, setTyped] = useState("");
  const wanted = typed.trim().toLowerCase();
  const found = rows.filter(({ tech }) => tech.name.toLowerCase().includes(wanted));
  const isFull = rows.filter(({ picked }) => picked).length >= MAX_OFFERED_TECHS;
  return (
    <>
      <PickPart>
        <Input
          type="search"
          label={t("newJob.who.find")}
          hideLabel
          icon="search"
          placeholder={t("newJob.who.find")}
          autoComplete="off"
          autoFocus
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
        />
      </PickPart>
      {found.length === 0 ? (
        <PickPart>
          <DrawerNote role="status">
            {t("newJob.who.nobodyCalled", { name: typed.trim() })}
          </DrawerNote>
        </PickPart>
      ) : (
        <PickScroll>
          {GROUPS.map((state) => {
            const group = found.filter((row) => row.state === state);
            return group.length === 0 ? null : (
              <PickRows
                key={state}
                label={t(`newJob.who.group.${state}`)}
                rows={group.map(rowOf)}
                onPress={onPress}
              />
            );
          })}
        </PickScroll>
      )}
      <PickPart>
        {isFull ? (
          <DrawerNote role="status">
            {t("newJob.who.most", { count: MAX_OFFERED_TECHS })}
          </DrawerNote>
        ) : null}
        <TextLink onClick={onLess}>{t("newJob.who.less")}</TextLink>
      </PickPart>
    </>
  );
}

function Techs({ rows, onPress }: Rows) {
  const [isAll, setAll] = useState(false);
  const { shown, hasMore, pickedInList } = techsOnPage(
    rows,
    rows.filter(({ picked }) => picked).map(({ tech }) => tech.id),
  );
  if (hasMore && isAll)
    return <AllTechs rows={rows} onPress={onPress} onLess={() => setAll(false)} />;
  const free = t("newJob.who.freeCount", {
    count: rows.filter(({ state }) => state === "free").length,
  });
  return (
    <>
      <PickRows rows={shown.map(rowOf)} onPress={onPress} />
      {hasMore ? (
        <PickPart>
          <TextLink onClick={() => setAll(true)}>
            {t("newJob.who.allTechs", { count: rows.length })}
          </TextLink>
          <DrawerNote>
            {pickedInList > 0 ? t("newJob.who.morePicked", { free, count: pickedInList }) : free}
          </DrawerNote>
        </PickPart>
      ) : null}
    </>
  );
}

const everyoneOf = ({ title, line, picked }: EveryoneRow): PickRow => ({
  id: "free",
  title,
  line,
  icon: "users",
  checked: picked,
});

export function WhoGetsIt({ form }: { form: NewJobForm }) {
  const { who } = form;
  if (!who.card) return null;
  const { band, everyone, rows, isAlone, others } = who.card;
  return (
    <div data-field="who">
      <PickCard
        title={t("newJob.whoGetsIt")}
        aside={band?.text}
        isAsideWarning={band?.isWarning}
        choices={others}
        onChoose={(value) => form.setWho(withWho(who.who === value ? "free" : (value as Who)))}
      >
        {everyone ? (
          <PickRows rows={[everyoneOf(everyone)]} onPress={() => form.setWho(withWho("free"))} />
        ) : null}
        {who.isFailed ? (
          <PickPart>
            <DrawerNote
              role="alert"
              action={
                <Button size="sm" variant="secondary" onClick={who.retry}>
                  {t("newJob.retry")}
                </Button>
              }
            >
              {t("newJob.who.failed")}
            </DrawerNote>
          </PickPart>
        ) : null}
        {isAlone ? (
          <PickPart>
            <DrawerNote>{t("newJob.who.empty")}</DrawerNote>
          </PickPart>
        ) : null}
        <Techs rows={rows} onPress={(id) => form.setWho(who.tapped(id))} />
      </PickCard>
    </div>
  );
}
