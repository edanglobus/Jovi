// Call, Text and Map in the head of a job, customer or tech panel (B374, moved down from jobs, B469). Map
// asks which map app (B789).
import { callUrl, type MapApp, mapAppUrl } from "@jovi/shared";
import { Button, ButtonLink, type IconName, Menu, type MenuItem } from "@jovi/ui/web";
import { t } from "../../i18n";

export type Contact = { phone?: string | null; address?: string | null };
export type ContactLink = { label: string; href: string; icon: IconName };

/** On a computer Google Maps comes first; the phone asks its own first. */
const WEB_MAPS: readonly MapApp[] = ["google", "apple", "waze"];

/** Each map app as a link with the directions. */
export const mapItems = (address: string): MenuItem[] =>
  WEB_MAPS.map((app) => ({ label: t(`ui.maps.${app}`), href: mapAppUrl(app, address) }));

/** Call and Text, only with a phone. */
export function contactLinks({ phone }: Pick<Contact, "phone">): ContactLink[] {
  if (!phone) return [];
  return [
    { label: t("jobs.panel.call"), href: callUrl(phone), icon: "phone" },
    { label: t("jobs.panel.text"), href: `sms:${phone}`, icon: "message" },
  ];
}

/** `isNewLook`: soft blue, and Message as the phone says it (B905). */
export function ContactLinks({ isNewLook = false, ...contact }: Contact & { isNewLook?: boolean }) {
  const { address } = contact;
  const variant = isNewLook ? "soft" : "secondary";
  return (
    <>
      {contactLinks(contact).map(({ label, href, icon }) => (
        <ButtonLink key={label} href={href} icon={icon} size="sm" variant={variant}>
          {isNewLook && icon === "message" ? t("jobPage.message") : label}
        </ButtonLink>
      ))}
      {address ? (
        <Menu
          label={t("jobs.panel.map")}
          items={mapItems(address)}
          align="start"
          trigger={
            <Button icon="map" size="sm" variant={variant}>
              {t("jobs.panel.map")}
            </Button>
          }
        />
      ) : null}
    </>
  );
}
