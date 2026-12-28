// Closing your own job in the new look (B903): one question over the job, the full form when more is
// needed, and a blue page at the end. ./CloseJobScreen is the look before it; both stand until B920.
import { BluePage } from "@jovi/ui";
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useState } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { closedWords, type EndWords, savedWords } from "../close-ask";
import { CloseForm } from "../components/CloseForm";
import { CloseSheet } from "../components/CloseSheet";
import { type PageJob, useClosePage } from "../hooks/use-close-page";

export function CloseOwnJob({
  businessId,
  jobId,
  number: givenNumber,
  job,
  businessName,
  hasShare,
}: {
  businessId: string;
  jobId: string;
  number: number | null;
  /** Its tax rate and told price, from the page that opened this one; not given: read here. */
  job: PageJob | undefined;
  businessName: string | null;
  hasShare: boolean;
}) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const page = useClosePage(businessId, jobId, "done", null, job, !isOpen);
  // Without a price, or with a tax rate nobody could read, there is more to say than how they paid.
  if (!isOpen && !page.isReading && (!page.priceTold || page.tax.isUnread)) setIsOpen(true);

  const { outcome, savedBody, savedState: state } = page;
  const closed = outcome?.kind === "closed" ? closedWords(outcome.close) : null;
  const saved =
    savedBody?.result === "done"
      ? savedWords(savedBody, page.preview.view, { hasShare, state })
      : null;
  const words = closed ?? saved;
  if (words) return <End words={words} onDone={() => router.dismissTo("/today")} />;
  if (isOpen) {
    return (
      <CloseForm
        page={{ ...page, number: givenNumber ?? page.number }}
        mode="done"
        businessName={businessName}
        onBack={() => router.back()}
      />
    );
  }
  return (
    <CloseSheet
      page={page}
      onMore={(at) => {
        page.setPartsOpen(at === "parts");
        setIsOpen(true);
      }}
      onBack={() => router.back()}
    />
  );
}

function End({ words, onDone }: { words: EndWords; onDone: () => void }) {
  const { top, bottom } = useSafeAreaInsets();
  return (
    <>
      <StatusBar style="light" />
      <BluePage
        {...words}
        action={{ label: t("close.nextJob"), onPress: onDone }}
        insets={{ top, bottom }}
      />
    </>
  );
}
