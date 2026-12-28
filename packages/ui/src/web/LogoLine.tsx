// Web LogoLine (design/v4/servlex-look): the Servlex mark as progress, the phone's twin. Silent: the
// words beside it say the same.
import { LOGO_LINE, shareDone } from "../icons/logo-line";

const { path, length, width, dot, viewBox } = LOGO_LINE;
const LINE = { d: path, fill: "none", strokeWidth: width, strokeLinecap: "round" } as const;

export type LogoLineProps = { done: number; all: number; size: number };

export function LogoLine({ done, all, size }: LogoLineProps) {
  const share = shareDone(done, all);
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox={viewBox} className="block shrink-0">
      <path {...LINE} className="stroke-day-track" />
      {/* A line of no length would still show its round end. */}
      {share > 0 ? (
        <path
          {...LINE}
          strokeDasharray={`${length} ${length * 2}`}
          strokeDashoffset={length * (1 - share)}
          className="stroke-day-text transition-[stroke-dashoffset] duration-500 ease-out motion-reduce:transition-none"
        />
      ) : null}
      <circle {...dot} className={share === 1 ? "fill-day-text" : "fill-day-track"} />
    </svg>
  );
}
