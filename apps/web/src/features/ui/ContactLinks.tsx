// Call, Text and Map in the head of a job, customer or tech panel (B374, moved down from jobs, B469).
import { callUrl } from "@jovi/shared";
import { ButtonLink, type IconName } from "@jovi/ui/web";
import { t } from "../../i18n";

export type Contact = { phone?: string | null; address?: string | null };
export type ContactLink = { label: string; href: string; icon: IconName; newTab?: boolean };

/** Call, Text and Map, each only when the person has what it needs. */
export function contactLinks({ phone, address }: Contact): ContactLink[] {
  return [
    ...(phone
      ? ([
          { label: t("jobs.panel.call"), href: callUrl(phone), icon: "phone" },
          { label: t("jobs.panel.text"), href: `sms:${phone}`, icon: "message" },
        ] as const)
      : []),
    ...(address
      ? ([
          {
            label: t("jobs.panel.map"),
            href: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`,
            icon: "map",
            newTab: true,
          },
        ] as const)
      : []),
  ];
}

export function ContactLinks(contact: Contact) {
  return contactLinks(contact).map(({ label, href, icon, newTab }) => (
    <ButtonLink
      key={label}
      href={href}
      icon={icon}
      size="sm"
      variant="secondary"
      {...(newTab && { target: "_blank", rel: "noopener noreferrer" })}
    >
      {label}
    </ButtonLink>
  ));
}
