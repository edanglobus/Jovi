// One edit page under Business settings (B476). ../edit.ts says what shows; the part's fields draw it.
import { Redirect } from "expo-router";
import { t } from "../../../i18n";
import { EditPage, ReadNote } from "../../shell";
import { backToBusiness } from "../../team";
import { type EditPart, isEditPart } from "../business";
import {
  AddressFields,
  ContactFields,
  ReviewsFields,
  TaxFields,
  ZoneFields,
} from "../components/EditFields";
import { ShareFields } from "../components/ShareFields";
import { editTitle, type ReadyView, type Typed } from "../edit";
import { useBusinessEdit } from "../hooks/use-edit";

export function BusinessEditScreen({ businessId, part }: { businessId: string; part: string }) {
  if (!isEditPart(part)) return <Redirect href={`/business/${businessId}`} />;
  return <PartPage businessId={businessId} part={part} />;
}

function PartPage({ businessId, part }: { businessId: string; part: EditPart }) {
  const { view, set, step, save, readAgain } = useBusinessEdit(businessId, part);
  const back = { label: t("businessSettings.back"), onPress: () => backToBusiness(businessId) };
  const frame = { back, title: editTitle(part) };
  if (view.kind !== "ready") {
    return (
      <EditPage {...frame}>
        <ReadNote
          text={view.text}
          retry={view.kind === "failed" ? { label: view.retry, onPress: readAgain } : undefined}
        />
      </EditPage>
    );
  }
  return (
    <EditPage
      {...frame}
      why={view.why}
      problem={view.problem}
      save={{
        label: t("businessSettings.edit.save"),
        isSaving: view.locked,
        onPress: () => void save(),
      }}
    >
      <Fields view={view} onChange={set} onStep={step} />
    </EditPage>
  );
}

function Fields(props: {
  view: ReadyView;
  onChange: (values: Typed) => void;
  onStep: (by: 1 | -1) => void;
}) {
  const { view, onChange, onStep } = props;
  switch (view.part) {
    case "contact":
      return <ContactFields view={view} onChange={onChange} />;
    case "address":
      return <AddressFields view={view} onChange={onChange} />;
    case "reviews":
      return <ReviewsFields view={view} onChange={onChange} />;
    case "share":
      return <ShareFields view={view} onChange={onChange} onStep={onStep} />;
    case "tax":
      return <TaxFields view={view} onChange={onChange} />;
    case "time-zone":
      return <ZoneFields view={view} onChange={onChange} />;
  }
}
