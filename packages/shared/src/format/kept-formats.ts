// Makes each date and money format once and keeps it. Making one takes about 70 times as long as using
// it, and a list needs several per row, so a page of jobs made hundreds of them at each draw.

/** Few are ever in use: a style for each time zone. A stop, so a server with many zones holds no more. */
const MAX_KEPT = 500;

function keep<Options, Format>(make: (locale: string, options: Options) => Format) {
  const kept = new Map<string, Format>();
  return (locale: string, options: Options): Format => {
    const key = `${locale}${JSON.stringify(options)}`;
    const held = kept.get(key);
    if (held) return held;
    const made = make(locale, options);
    if (kept.size >= MAX_KEPT) kept.clear();
    kept.set(key, made);
    return made;
  };
}

/** Name the time zone: without one the format keeps the zone the phone was in when it was made. */
type DateOptions = Intl.DateTimeFormatOptions & { timeZone: string };

/** As `new Intl.DateTimeFormat`, made once. Throws on an unknown time zone. */
export const dateTimeFormat = keep(
  (locale, options: DateOptions) => new Intl.DateTimeFormat(locale, options),
);

/** As `new Intl.NumberFormat`, made once. */
export const numberFormat = keep(
  (locale, options: Intl.NumberFormatOptions) => new Intl.NumberFormat(locale, options),
);
