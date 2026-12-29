import type { BusinessActions } from "@jovi/shared";
import { Button } from "@jovi/ui/web";
import { type ReactNode, useCallback, useEffect, useState } from "react";
import { t } from "../../../i18n";
import { PageBackground } from "../../appearance";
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
import { useFind } from "../hooks/use-find";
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

/**
 * The frame of every owner page (ADR 0016, v4 B344): sidebar, toolbar and the content area. On a
 * phone the sidebar is behind the toolbar's menu button (B415).
 */
export function AppShell({
  pathname,
  businesses,
  account,
  isNewLook = false,
  onGo,
  children,
}: {
  pathname: string;
  businesses: BusinessActions;
  /** The account menu's log out (`useLogOut`); without it no menu shows. */
  account?: { logOut: () => void; failed: boolean };
  /** For New job (B908); asked by the layout, so the frame needs no settings. */
  isNewLook?: boolean;
  /** Opens an address of the app; without it there is no Find (B911). */
  onGo?: ((href: string) => void) | undefined;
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
  const { openFind, find } = useFind({
    businesses,
    onGo: isNewLook ? onGo : undefined,
    onNewJob: canCreate ? openNewJob : null,
  });
  useTabTitle(pathname);
  // New job and the bell, on the page's title line (design v4 327:2679).
  const toolbar = (
    <>
      {canCreate ? (
        <NewJobButton pathname={pathname} phone={phone} onClick={() => openNewJob()} />
      ) : null}
      <NotificationsBell isNewLook={isNewLook} />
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
          onFind={openFind}
          onLogOut={account?.logOut}
        />
      )}
      <main
        className="shell-page"
        style={{
          flex: 1,
          minInlineSize: 0,
          padding: phone ? "var(--space-lg)" : "var(--space-xl)",
          // The background fills it.
          position: "relative",
        }}
      >
        <PageBackground isPhone={phone} />
        {/* Placed, so it is over the background. No layer of its own: a page's drawer goes over the sidebar. */}
        <div
          style={{ position: "relative", maxInlineSize: CONTENT_MAX_WIDTH, marginInline: "auto" }}
        >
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
                      onFind={openFind}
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
      {find}
      {newJob ? (
        <NewJobDrawer
          businesses={businesses}
          customer={newJob.customer}
          slot={newJob.slot}
          isNewLook={isNewLook}
          onClose={closeNewJob}
          onLate={addLate}
        />
      ) : null}
    </div>
  );
}
