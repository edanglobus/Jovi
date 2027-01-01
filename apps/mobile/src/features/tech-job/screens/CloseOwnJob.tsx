// Closing your own job in the new look (B903): one question over the job, the full form when more is
// needed, and a blue page at the end. ./CloseJobScreen is the look before it; both stand until B920.
import { BluePage } from "@jovi/ui";
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useState } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { closedWords, type EndWords, savedWords } from "../close-ask";
import { Saved } from "../components/CloseEnd";
import { CloseForm } from "../components/CloseForm";
import { CloseSheet } from "../components/CloseSheet";
import { type ClosePage, type PageJob, useClosePage } from "../hooks/use-close-page";
import { whoseJob } from "../not-paid";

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

  const { savedBody, savedState: state } = page;
  const words = endWords(page, hasShare, businessName);
  const whose = whoseJob(null, hasShare);
  const leave = () => router.dismissTo("/today");
  if (words) return <End words={words} onDone={leave} />;
  // "The customer canceled" waits on the phone: no second close of the job.
  if (savedBody) {
    const { view } = page.preview;
    return (
      <Saved
        {...{ body: savedBody, view, number: givenNumber ?? page.number, hasShare, state }}
        whose={whose}
        onDone={leave}
      />
    );
  }
  if (isOpen) {
    return (
      <CloseForm
        page={{ ...page, number: givenNumber ?? page.number }}
        mode="done"
        businessName={businessName}
        whose={whose}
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

/** Null: not closed yet, or the customer canceled. */
function endWords(
  page: ClosePage,
  hasShare: boolean,
  businessName: string | null,
): EndWords | null {
  const { outcome, savedBody, savedState: state, preview } = page;
  if (outcome?.kind === "closed") {
    return closedWords(outcome.close, hasShare, {
      method: page.form.paymentMethod,
      businessName,
    });
  }
  if (!savedBody || savedBody.result === "customer_canceled") return null;
  return savedWords(savedBody, preview.view, { hasShare, state });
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
