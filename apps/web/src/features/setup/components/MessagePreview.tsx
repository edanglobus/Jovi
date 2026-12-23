// The picture beside setup step 5 (B472): the invite as it lands on the tech's phone, from the owner.
import { Avatar, PhoneFrame } from "@jovi/ui/web";
import { useQuery } from "@tanstack/react-query";
import { t } from "../../../i18n";
import { type InviteView, messageText, myLoginQuery } from "../../ui";

/** Never the real link: this one only looks like it. */
const standIn = () => `${window.location.host}/join`;

export function MessagePreview({ invite }: { invite: InviteView }) {
  const { data: login } = useQuery(myLoginQuery);
  const from = login?.name?.trim() || invite.businessName;
  const link = standIn();
  const message = messageText(invite, link);
  // The link is drawn as a phone draws it, wherever the words put it.
  const [before = "", after] = message?.split(link) ?? [];
  return (
    <PhoneFrame>
      {from ? (
        <div className="setup-sms-from">
          <Avatar name={from} className="setup-sms-mark" />
          <p>{from}</p>
        </div>
      ) : null}
      {message === null ? null : (
        <>
          <p className="setup-sms">
            {before}
            {after === undefined ? null : <span>{link}</span>}
            {after}
          </p>
          <p className="setup-sms-time">{t("setUpInvite.messageTime")}</p>
        </>
      )}
    </PhoneFrame>
  );
}
