// A `Dialog` in the Servlex look (design/v4/servlex-look/29-small-questions.webp): what happens and who is told, then
// the main way in color and the safe one in gray; words in red take something away. The X changes nothing.
import { Modal } from "react-native";
import type { DialogProps } from "../dialog-props";
import { NewGroups, type SheetRoom } from "../group-look";
import { BottomSheet } from "./BottomSheet";
import { Button } from "./Button";
import { FormNote } from "./FormNote";

type Props = DialogProps & { room: SheetRoom };

export function QuestionSheet({ inline = false, ...props }: Props) {
  if (inline) return <Sheet {...props} />;
  return (
    <Modal
      visible={props.visible}
      transparent
      animationType="fade"
      onRequestClose={() => close(props)}
    >
      {props.visible ? <Sheet {...props} /> : null}
    </Modal>
  );
}

const isBusy = ({ main, second }: Props) => main.loading === true || second?.loading === true;
/** What is on its way can't be left half done. */
const close = (props: Props) => {
  if (!isBusy(props)) props.onClose();
};

function Sheet(props: Props) {
  const { title, body, children, failed, main, second, last, room } = props;
  const safe = second?.danger ? null : second;
  return (
    <NewGroups>
      <BottomSheet
        title={title}
        line={body}
        close={{ label: room.closeLabel, onPress: () => close(props), disabled: isBusy(props) }}
        insets={room.insets}
        footer={
          <>
            {failed ? <FormNote tone="error">{failed}</FormNote> : null}
            <Button
              variant={main.danger ? "destructive" : "primary"}
              loading={main.loading === true}
              disabled={main.disabled === true}
              onPress={main.onPress}
            >
              {main.label}
            </Button>
            {[safe, last].map((one, place) =>
              one ? (
                <Button
                  key={place === 0 ? "safe" : "last"}
                  variant="secondary"
                  loading={one.loading === true}
                  disabled={one.disabled === true}
                  onPress={one.onPress}
                >
                  {one.label}
                </Button>
              ) : null,
            )}
            {second?.danger ? (
              <Button
                variant="quietDestructive"
                loading={second.loading === true}
                disabled={second.disabled === true}
                onPress={second.onPress}
              >
                {second.label}
              </Button>
            ) : null}
          </>
        }
      >
        {children}
      </BottomSheet>
    </NewGroups>
  );
}
