// "Choose" at the end of the Jobs title, in the new look (B943): holding a row does nothing anyone would find.
import { TextLink } from "@jovi/ui";
import { t } from "../../../i18n";
import { useIsNewLook } from "../../appearance";
import { useSignedIn } from "../../auth";
import { jobsBusiness } from "../../job-routes";
import { canChoose } from "../choose";

export function ChooseButton({ onOpen }: { onOpen: () => void }) {
  const signedIn = useSignedIn();
  const isNewLook = useIsNewLook();
  const businessId = signedIn ? jobsBusiness(signedIn.businesses) : null;
  if (!isNewLook || !signedIn || !businessId) return null;
  if (!canChoose(businessId, signedIn.businesses)) return null;
  return (
    <TextLink aria-label={t("search.choose.openSpoken")} onPress={onOpen}>
      {t("search.choose.open")}
    </TextLink>
  );
}
