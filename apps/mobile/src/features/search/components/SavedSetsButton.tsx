// The bookmark on the Jobs title row (design search-and-filters-shared): opens Saved sets.
import { IconButton } from "@jovi/ui";
import { useSignedIn } from "../../auth";
import { bookmarkButton, jobsBusiness } from "../search";

export function SavedSetsButton({ onPress }: { onPress: () => void }) {
  const signedIn = useSignedIn();
  const businessId = signedIn ? jobsBusiness(signedIn.businesses) : null;
  if (!signedIn || !businessId) return null;
  const button = bookmarkButton(signedIn.businesses[businessId] ?? []);
  return (
    <IconButton icon={button.icon} accessibilityLabel={button.label} size={44} onPress={onPress} />
  );
}
