import type { BusinessActions } from "@jovi/shared";
import { Button } from "@jovi/ui/web";
import { type ReactNode, useCallback, useEffect, useState } from "react";
import { t } from "../../../i18n";
import { AppLogo } from "../../brand";
import { type LateJob, loadNewJob, NewJobDrawer } from "../../new-job";
import { NotificationsBell } from "../../notifications";
import {
  Banner,
  CONTENT_MAX_WIDTH,
  firstBusinessWith,
  type NewJobCustomer,
  NewJobOpener,
  type NewJobSlot,
  PageToolbar,
} from "../../ui";
import { usePhoneWindow } from "../hooks/use-narrow-window";
import { useSidebarCollapsed } from "../hooks/use-sidebar-collapsed";
import { useTabTitle } from "../hooks/use-tab-title";
import { PhoneMenu } from "./PhoneMenu";
import { WebSidebar } from "./WebSidebar";

/** Where a new job is the main thing to do; elsewhere it is a second button. */
const NEW_JOB_PAGES: ReadonlySet<string> = new Set(["/", "/jobs", "/calendar", "/customers"]);
/** The New job form's file is asked this long after the shell shows. */
const NEW_JOB_LOAD_MS = 1500;

function NewJobButton(props: { pathname: string; phone: boolean; onClick: () => void }) {
  return (
    <Button
      variant={NEW_JOB_PAGES.has(props.pathname) ? "primary" : "secondary"}
      size={props.phone ? "sm" : "md"}
      icon="plus"
      onClick={props.onClick}
    >
      {t("newJob.open")}
    </Button>
  );
}

/** A background's own color, fading into the page's (B673). Clean has none. It scrolls away. */
const TOP_COLOR =
  "linear-gradient(var(--color-bg-top, var(--color-bg-page)), var(--color-bg-page) 260px)";

/**
 * The frame of every owner page (ADR 0016, v4 B344): sidebar, toolbar and the content area. On a
 * phone the sidebar is behind the toolbar's menu button (B415).
 */
export function AppShell({
  pathname,
  businesses,
  account,
  children,
}: {
  pathname: string;
  businesses: BusinessActions;
  /** The account menu's log out (`useLogOut`); without it no menu shows. */
  account?: { logOut: () => void; failed: boolean };
  children: ReactNode;
}) {
  const { collapsed, toggle, itemPicked } = useSidebarCollapsed();
  const phone = usePhoneWindow();
  // Mounted only while open: its draft lives in the tab, not here.
  const [newJob, setNewJob] = useState<{
    customer?: NewJobCustomer | undefined;
    slot?: NewJobSlot | undefined;
  } | null>(null);
  const openNewJob = useCallback(
    (customer?: NewJobCustomer, slot?: NewJobSlot) => setNewJob({ customer, slot }),
    [],
  );
  const closeNewJob = useCallback(() => setNewJob(null), []);
  // New job sends that failed after the business changed: their form is gone (B519). Newest first.
  const [lateJobs, setLateJobs] = useState<LateJob[]>([]);
  const dropLate = (jobId: string) =>
    setLateJobs((all) => all.filter((one) => one.jobId !== jobId));
  const addLate = (late: LateJob) =>
    setLateJobs((all) => [late, ...all.filter((one) => one.jobId !== late.jobId)]);
  // How many page headers draw the toolbar now: none, and the shell gives it a line of its own.
  const [headers, setHeaders] = useState(0);
  const claim = useCallback(() => {
    setHeaders((count) => count + 1);
    return () => setHeaders((count) => count - 1);
  }, []);
  const canCreate = firstBusinessWith(businesses, ["job.create"]) !== null;
  useEffect(() => {
    if (!canCreate) return;
    // After the page's own files and reads; a failure shows when the drawer is opened.
    const timer = setTimeout(() => void loadNewJob().catch(() => undefined), NEW_JOB_LOAD_MS);
    return () => clearTimeout(timer);
  }, [canCreate]);
  useTabTitle(pathname);
  // New job and the bell, on the page's title line (design v4 327:2679).
  const toolbar = (
    <>
      {canCreate ? (
        <NewJobButton pathname={pathname} phone={phone} onClick={() => openNewJob()} />
      ) : null}
      <NotificationsBell />
    </>
  );
  return (
    <div
      style={{
        display: "flex",
        minBlockSize: "100vh",
        background: "var(--color-bg-page)",
        color: "var(--color-ink)",
        fontFamily: "var(--font-family)",
      }}
    >
      {phone ? null : (
        <WebSidebar
          pathname={pathname}
          businesses={businesses}
          collapsed={collapsed}
          onToggle={toggle}
          onItemPicked={itemPicked}
          onLogOut={account?.logOut}
        />
      )}
      <main
        style={{
          flex: 1,
          minInlineSize: 0,
          padding: phone ? "var(--space-lg)" : "var(--space-xl)",
          // The street of Today is placed from its top (B673).
          position: "relative",
          background: TOP_COLOR,
        }}
      >
        <div style={{ maxInlineSize: CONTENT_MAX_WIDTH, marginInline: "auto" }}>
          {account?.failed || lateJobs.length > 0 ? (
            // Sticky, so it shows on a scrolled page too.
            <div style={{ position: "sticky", insetBlockStart: "var(--space-md)", zIndex: 1 }}>
              {account?.failed ? (
                <Banner type="error" title={t("logOut.failed")} body={t("logOut.failedBody")} />
              ) : null}
              {lateJobs.map((one) => (
                <Banner
                  key={one.jobId}
                  type="error"
                  title={one.title}
                  body={one.line}
                  action={{ label: t("ui.close"), onPress: () => dropLate(one.jobId) }}
                />
              ))}
            </div>
          ) : null}
          {/* A phone has no room by the title: the toolbar is its own line, after the menu. */}
          {phone || headers === 0 ? (
            <div
              style={{
                // Over the street of Today, which starts at the top of `<main>` (B673).
                position: "relative",
                zIndex: 1,
                display: "flex",
                alignItems: "center",
                gap: "var(--space-sm)",
                marginBlockEnd: "var(--space-md)",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "var(--space-md)",
                  marginInlineEnd: "auto",
                }}
              >
                {phone ? (
                  <>
                    <PhoneMenu
                      pathname={pathname}
                      businesses={businesses}
                      onLogOut={account?.logOut}
                    />
                    <AppLogo collapsed />
                  </>
                ) : null}
              </div>
              {toolbar}
            </div>
          ) : null}
          <PageToolbar value={phone ? null : { toolbar, claim }}>
            <NewJobOpener value={openNewJob}>{children}</NewJobOpener>
          </PageToolbar>
        </div>
      </main>
      {newJob ? (
        <NewJobDrawer
          businesses={businesses}
          customer={newJob.customer}
          slot={newJob.slot}
          onClose={closeNewJob}
          onLate={addLate}
        />
      ) : null}
    </div>
  );
}
