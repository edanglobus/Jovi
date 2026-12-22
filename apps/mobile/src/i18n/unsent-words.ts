// "2 status moves, 1 closed job and 1 photo": unsent work in words, for the sign out warning (B243)
// and the delete screen (B324).
import { t } from ".";

export function unsentWords({
  moves,
  closes,
  photos,
}: {
  moves: number;
  closes: number;
  photos: number;
}): string {
  const parts = [
    moves > 0 ? t("me.signOutUnsent.moves", { count: moves }) : null,
    closes > 0 ? t("me.signOutUnsent.closes", { count: closes }) : null,
    photos > 0 ? t("me.signOutUnsent.photos", { count: photos }) : null,
  ].filter((part): part is string => part !== null);
  const last = parts.pop() ?? "";
  return parts.length === 0 ? last : t("me.signOutUnsent.join", { first: parts.join(", "), last });
}
