import { paymentMethods } from "@jovi/shared";
import type { ReactNode } from "react";
import { t } from "../../../i18n";
import { Button, Drawer, text } from "../../ui";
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
 * Filter jobs (shared filter sheet, as a Drawer on web): Date, Status, Technician, Payment.
 * Choices apply at once; the button shows the live answer's count and closes the drawer.
 */
export function FilterDrawer({
  open,
  filters,
  techs,
  count,
  onFilters,
  onReset,
  onClose,
}: {
  open: boolean;
  filters: JobFilters;
  techs: Tech[];
  count: number;
  onFilters: (next: JobFilters) => void;
  onReset: () => void;
  onClose: () => void;
}) {
  const footer = (
    <>
      <Button variant="ghost" onPress={onReset}>
        {t("jobs.reset")}
      </Button>
      <Button onPress={onClose}>{t("jobs.show", { count })}</Button>
    </>
  );
  return (
    <Drawer open={open} title={t("jobs.filters")} onClose={onClose} footer={footer}>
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
          {STATUS_CHOICES.map((status) => (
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
