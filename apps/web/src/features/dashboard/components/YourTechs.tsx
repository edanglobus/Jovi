import { type Board, type Calendar, callUrl } from "@jovi/shared";
import { ButtonLink, GroupCard, ListRow } from "@jovi/ui/web";
import { personName, t } from "../../../i18n";
import { AppLink } from "../../ui";
import { moreToday, techLine } from "../today";

/** Each tech now: on a job, free or off, what else they have today, with Call. */
export function YourTechs({ board, calendar }: { board: Board; calendar: Calendar | null }) {
  if (board.techs.length === 0) return <NoTechs />;
  return (
    <GroupCard title={t("dashboard.techs")}>
      {board.techs.map((tech) => {
        const name = personName(tech.name);
        return (
          <ListRow
            key={tech.id}
            avatar={name}
            title={name}
            line={[techLine(tech, board.timeZone), moreToday(tech, calendar)]
              .filter(Boolean)
              .join(" · ")}
            end={
              tech.phone ? (
                <ButtonLink
                  href={callUrl(tech.phone)}
                  variant="tertiary"
                  size="sm"
                  aria-label={t("dashboard.needsYou.call", { name })}
                >
                  {t("dashboard.techs.call")}
                </ButtonLink>
              ) : null
            }
          />
        );
      })}
    </GroupCard>
  );
}

function NoTechs() {
  const label = t("dashboard.techs.openTeam");
  return (
    <GroupCard title={t("dashboard.techs")}>
      <ListRow
        title={t("dashboard.techs.none")}
        end={
          <ButtonLink
            href="/team"
            variant="secondary"
            size="sm"
            render={<AppLink href="/team">{label}</AppLink>}
          >
            {label}
          </ButtonLink>
        }
      />
    </GroupCard>
  );
}
