import { PageHeader as WebPageHeader } from "@jovi/ui/web";
import type { ReactNode } from "react";
import { PageToolbarSlot, useClaim } from "./page-toolbar";

/** Top of every page: the v4 PageHeader, then the shell's New job and bell on the title's line. */
export function PageHeader({
  title,
  eyebrow,
  avatar,
  badge,
  subtitle,
  actions,
  tools,
  isOneRow = false,
}: {
  title: string;
  /** The way back, above the title. */
  eyebrow?: ReactNode;
  /** A person's page: their name, for the avatar before the title. */
  avatar?: string;
  /** Beside the title. */
  badge?: ReactNode;
  subtitle?: string;
  actions?: ReactNode;
  /** What works on the page's list; in the new look a part of the low top (B952). */
  tools?: ReactNode;
  /** One short button and a short title: on a phone too they share the row. */
  isOneRow?: boolean;
}) {
  // Read with a Consumer, not a hook: node tests call hook-free pages as plain functions.
  return (
    <PageToolbarSlot>
      {(slot) => {
        const toolbar = slot ? <Claimed claim={slot.claim}>{slot.toolbar}</Claimed> : null;
        return (
          <WebPageHeader
            title={title}
            eyebrow={eyebrow}
            {...(avatar !== undefined && { avatar })}
            badge={badge}
            subtitle={subtitle}
            isOneRow={isOneRow}
            tools={tools}
            corner={slot?.isCorner ? toolbar : null}
            actions={
              toolbar && !slot?.isCorner ? (
                <>
                  {actions}
                  {toolbar}
                </>
              ) : (
                actions
              )
            }
          />
        );
      }}
    </PageToolbarSlot>
  );
}

/** Draws the toolbar and tells the shell this header has it. */
function Claimed({ claim, children }: { claim: () => () => void; children: ReactNode }) {
  useClaim(claim);
  return children;
}
