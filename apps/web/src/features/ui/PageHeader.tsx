import { PageHeader as WebPageHeader } from "@jovi/ui/web";
import type { ReactNode } from "react";

/** Top of every page: the v4 PageHeader from @jovi/ui/web (B344), same props as before. */
export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}) {
  return <WebPageHeader title={title} subtitle={subtitle} actions={actions} />;
}
