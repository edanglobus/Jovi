import { PageHeader as WebPageHeader } from "@jovi/ui/web";
import type { ReactNode } from "react";
import { PageToolbarSlot, useClaim } from "./page-toolbar";

/** Top of every page: the v4 PageHeader, then the shell's New job and bell on the title's line. */
export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}) {
  // Read with a Consumer, not a hook: node tests call hook-free pages as plain functions.
  return (
    <PageToolbarSlot>
      {(slot) => (
        <WebPageHeader
          title={title}
          subtitle={subtitle}
          actions={
            slot ? (
              <>
                {actions}
                <Claimed claim={slot.claim}>{slot.toolbar}</Claimed>
              </>
            ) : (
              actions
            )
          }
        />
      )}
    </PageToolbarSlot>
  );
}

/** Draws the toolbar and tells the shell this header has it. */
function Claimed({ claim, children }: { claim: () => () => void; children: ReactNode }) {
  useClaim(claim);
  return children;
}
