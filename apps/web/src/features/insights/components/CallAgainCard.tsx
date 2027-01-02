// The card "To call again" (B465, design v4 web-returning-customers): the first rows, the rest on a press.
import { ButtonLink, ChartCard, PersonList, TextLink } from "@jovi/ui/web";
import { useEffect, useRef, useState } from "react";
import { t } from "../../../i18n";
import type { CallAgainPart } from "../hooks/use-call-again";
import { callAgainCard, SHORT_LIST } from "../returning-customers";
import { asTall, CardLoading } from "./CardsRow";
import { PartError } from "./PartError";

export function CallAgainCard({
  callAgain,
  view,
  onRetry,
  isEarlier,
}: CallAgainPart & { isEarlier: boolean }) {
  const [showsAll, setShowsAll] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  // "See all" is gone after its press: the focus goes to the first customer it brought.
  useEffect(() => {
    if (showsAll) list.current?.querySelectorAll("a")[SHORT_LIST]?.focus();
  }, [showsAll]);
  if (view === "error") return <PartError title={t("insights.callAgainError")} onRetry={onRetry} />;
  if (!callAgain) return <CardLoading />;
  const { head, rows, seeAll } = callAgainCard(callAgain, isEarlier, new Date());
  const shown = showsAll ? rows : rows.slice(0, SHORT_LIST);
  return (
    <div style={asTall}>
      <ChartCard {...head}>
        {rows.length > 0 ? (
          <div ref={list}>
            <PersonList
              rows={shown.map(({ call, ...row }) => ({
                ...row,
                end: (
                  <ButtonLink
                    href={call.href}
                    variant="secondary"
                    size="sm"
                    icon="phone"
                    aria-label={call.name}
                  >
                    {t("insights.call")}
                  </ButtonLink>
                ),
              }))}
            />
          </div>
        ) : null}
        {shown.length < rows.length ? (
          <TextLink align="start" onClick={() => setShowsAll(true)}>
            {seeAll}
          </TextLink>
        ) : null}
      </ChartCard>
    </div>
  );
}
