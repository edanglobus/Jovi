// A job the person closed themselves (B905, design/v4/servlex-look 9-tech): what is theirs on the blue of a
// good end, the whole logo over it. The phone's twin is a page; here it leads the job's panel.
import { LogoLine } from "./LogoLine";

export type ClosedCardProps = {
  /** "$160.00", or words when nothing came in. */
  title: string;
  /** "came in. The job is closed." */
  line: string;
  notes?: readonly string[];
};

export function ClosedCard({ title, line, notes = [] }: ClosedCardProps) {
  return (
    <div
      role="status"
      className="m-0 box-border flex flex-col items-start gap-3 rounded-[18px] bg-day-middle bg-linear-[135deg] from-day-from via-day-middle via-45% to-day-to px-5 py-5 font-sans"
    >
      <LogoLine done={1} all={1} size={42} />{" "}
      <div>
        <p className="m-0 text-heading-1 text-day-text tabular-nums">{title}</p>{" "}
        <p className="m-0 text-body text-day-text">{line}</p>{" "}
        {notes.map((note) => (
          <p key={note} className="m-0 mt-1 text-body-small text-day-soft">
            {note}
          </p>
        ))}
      </div>
    </div>
  );
}
