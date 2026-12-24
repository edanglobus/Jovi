// "2 status moves, 1 closed job and 1 photo": unsent work in words, for the sign out warning (B243)
// and the delete screen (B324).
import { t } from ".";

export function unsentWords({
  moves,
  closes,
  photos,
  broken = 0,
}: {
  moves: number;
  closes: number;
  photos: number;
  broken?: number;
}): string {
  const parts = [
    moves > 0 ? t("me.signOutUnsent.moves", { count: moves }) : null,
    closes > 0 ? t("me.signOutUnsent.closes", { count: closes }) : null,
    photos > 0 ? t("me.signOutUnsent.photos", { count: photos }) : null,
    broken > 0 ? t("me.signOutUnsent.broken", { count: broken }) : null,
  ].filter((part): part is string => part !== null);
  const last = parts.pop() ?? "";
  return parts.length === 0 ? last : t("me.signOutUnsent.join", { first: parts.join(", "), last });
}
