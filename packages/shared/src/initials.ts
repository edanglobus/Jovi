/**
 * What stands for a person or a business with no picture: the first letters of the first two words,
 * "DR" for "Dana Rosen". A word with no letter or digit in it is skipped: "Hale & Sons" is "HS".
 */
export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/);
  const spoken = words.filter((word) => /[\p{L}\p{N}]/u.test(word));
  return (spoken.length > 0 ? spoken : words)
    .slice(0, 2)
    .map((word) => Array.from(word)[0] ?? "")
    .join("")
    .toUpperCase();
}
