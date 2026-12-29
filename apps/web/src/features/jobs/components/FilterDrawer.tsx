import { paymentMethods } from "@jovi/shared";
import { Button, Drawer } from "@jovi/ui/web";
import type { ReactNode } from "react";
import { t } from "../../../i18n";
import { text } from "../../ui";
import {
  DATE_PRESETS,
  type JobFilters,
  STATUS_CHOICES,
  withDate,
  withPayment,
  withStatus,
  withTech,
} from "../jobs";
import { chip, chipRow } from "./looks";

type Tech = { id: string; name: string };

function Group({ name, children }: { name: string; children: ReactNode }) {
  return (
    <section style={{ display: "flex", flexDirection: "column", gap: "var(--space-sm)" }}>
      <h3 style={{ ...text("headline"), margin: 0, color: "var(--color-ink)" }}>{name}</h3>
      <div style={chipRow}>{children}</div>
    </section>
  );
}

function Choice({ on, label, onPress }: { on: boolean; label: string; onPress: () => void }) {
  return (
    <button type="button" aria-pressed={on} onClick={onPress} style={chip(on)}>
      {label}
    </button>
  );
}

/**
 * Filter jobs in the shared side panel (B470): Date, Status, Technician, Payment.
 * Choices apply at once; the button shows the live answer's count and closes the drawer.
 */
export function FilterDrawer({
  open,
  filters,
  techs,
  views,
  count,
  onFilters,
  onReset,
  onClose,
}: {
  open: boolean;
  filters: JobFilters;
  techs: Tech[];
  /** In the new look (B910): in place of Status, with the views that have no pill. */
  views?: { label: string; isOn: boolean; onPress: () => void }[];
  count: number;
  onFilters: (next: JobFilters) => void;
  onReset: () => void;
  onClose: () => void;
}) {
  const footer = (
    <>
      <Button variant="secondary" size="sm" onClick={onReset}>
        {t("jobs.reset")}
      </Button>
      <Button size="sm" onClick={onClose}>
        {t("jobs.show", { count })}
      </Button>
    </>
  );
  return (
    <Drawer
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      subject="filters"
      title={t("jobs.filters")}
      closeLabel={t("ui.close")}
      footer={footer}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-xl)" }}>
        <Group name={t("jobs.group.date")}>
          {DATE_PRESETS.map((date) => (
            <Choice
              key={date}
              on={filters.date === date}
              label={t(`jobs.date.${date}`)}
              onPress={() => onFilters(withDate(filters, date))}
            />
          ))}
        </Group>
        <Group name={t("jobs.group.status")}>
          {views
            ? views.map(({ label, isOn, onPress }) => (
                <Choice key={label} on={isOn} label={label} onPress={onPress} />
              ))
            : STATUS_CHOICES.map((status) => (
                <Choice
                  key={status}
                  on={filters.status === status}
                  label={t(`jobs.status.${status}`)}
                  onPress={() => onFilters(withStatus(filters, status))}
                />
              ))}
        </Group>
        <Group name={t("jobs.group.tech")}>
          {techs.map((tech) => (
            <Choice
              key={tech.id}
              on={filters.techIds.includes(tech.id)}
              label={tech.name}
              onPress={() => onFilters(withTech(filters, tech.id))}
            />
          ))}
        </Group>
        <Group name={t("jobs.group.payment")}>
          {paymentMethods.map((payment) => (
            <Choice
              key={payment}
              on={filters.payments.includes(payment)}
              label={t(`jobs.payment.${payment}`)}
              onPress={() => onFilters(withPayment(filters, payment))}
            />
          ))}
        </Group>
      </div>
    </Drawer>
  );
}
