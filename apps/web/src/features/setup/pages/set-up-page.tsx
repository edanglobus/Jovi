// Setup steps 1 and 2 of a person with no business (B275, B322): the gate shows this at any path.

import { browserTimeZone } from "../business-steps";
import { BusinessStep } from "../components/BusinessStep";
import { TradeStep } from "../components/TradeStep";
import { useNewBusiness } from "../hooks/use-new-business";

/** The preview's day when the browser names no zone; Continue then says it can't save. */
const NO_ZONE = "UTC";

export function SetUpPage() {
  const setUp = useNewBusiness();
  if (setUp.step === 1) {
    return (
      <TradeStep
        trade={setUp.trade}
        isMissing={setUp.isTradeMissing}
        onPick={setUp.pickTrade}
        onContinue={setUp.toStep2}
      />
    );
  }
  return (
    <BusinessStep
      fields={setUp.fields}
      trade={setUp.trade}
      timeZone={browserTimeZone() ?? NO_ZONE}
      error={setUp.error}
      busy={setUp.busy}
      onContinue={setUp.save}
      onBack={setUp.back}
      onFinishLater={setUp.finishLater}
    />
  );
}
