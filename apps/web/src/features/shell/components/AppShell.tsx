import type { BusinessActions } from "@jovi/shared";
import { Button, TAB_BAR_ROOM } from "@jovi/ui/web";
import {
  type ComponentProps,
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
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
  usePhoneWindow,
  useSay,
} from "../../ui";
import { useFind } from "../hooks/use-find";
import { useSidebarCollapsed } from "../hooks/use-sidebar-collapsed";
import { useTabTitle } from "../hooks/use-tab-title";
import { PhoneMenu } from "./PhoneMenu";
import { PhoneTabs } from "./PhoneTabs";
import { WebSidebar } from "./WebSidebar";

/** Where a new job is the main thing to do; elsewhere it is a second button. In the new look it is everywhere. */
const NEW_JOB_PAGES: ReadonlySet<string> = new Set(["/", "/jobs", "/calendar", "/customers"]);
/** The New job form's file is asked this long after the shell shows. */
const NEW_JOB_LOAD_MS = 1500;

function NewJobButton(props: {
  pathname: string;
  phone: boolean;
  isNewLook: boolean;
  onClick: () => void;
}) {
  return (
    <Button
      variant={props.isNewLook || NEW_JOB_PAGES.has(props.pathname) ? "primary" : "secondary"}
      size={props.phone ? "sm" : "md"}
      icon="plus"
      onClick={props.onClick}
    >
      {t("newJob.open")}
    </Button>
  );
}

function Toolbar({
  onNewJob,
  ...props
}: Omit<ComponentProps<typeof NewJobButton>, "onClick"> & {
  /** Null: the person may not, or the bar at the foot has it. */
  onNewJob: (() => void) | null;
}) {
  return (
    <>
      {onNewJob ? <NewJobButton {...props} onClick={onNewJob} /> : null}
      <NotificationsBell isNewLook={props.isNewLook} />
    </>
  );
}

/** Asks for the New job form's file before it is pressed. */
function useNewJobFile(canCreate: boolean) {
  useEffect(() => {
    if (!canCreate) return;
    // After the page's own files and reads; a failure shows when the drawer is opened.
    const timer = setTimeout(() => void loadNewJob().catch(() => undefined), NEW_JOB_LOAD_MS);
    return () => clearTimeout(timer);
  }, [canCreate]);
}

/** New job sends that failed after the business changed: their form is gone (B519). Newest first. */
function useLateJobs() {
  const [lateJobs, setLateJobs] = useState<LateJob[]>([]);
  const dropLate = (jobId: string) =>
    setLateJobs((all) => all.filter((one) => one.jobId !== jobId));
  const addLate = (late: LateJob) =>
    setLateJobs((all) => [late, ...all.filter((one) => one.jobId !== late.jobId)]);
  return { lateJobs, dropLate, addLate };
}

/** What went wrong away from the page: a log out, or a New job whose form is gone. */
function Alerts({
  isLogOutFailed,
  late,
  onDrop,
}: {
  isLogOutFailed: boolean;
  late: readonly LateJob[];
  onDrop: (jobId: string) => void;
}) {
  if (!isLogOutFailed && late.length === 0) return null;
  return (
    // Sticky, so it shows on a scrolled page too.
    <div style={{ position: "sticky", insetBlockStart: "var(--space-md)", zIndex: 30 }}>
      {isLogOutFailed ? (
        <Banner type="error" title={t("logOut.failed")} body={t("logOut.failedBody")} />
      ) : null}
      {late.map((one) => (
        <Banner
          key={one.jobId}
          type="error"
          title={one.title}
          body={one.line}
          action={{ label: t("ui.close"), onPress: () => onDrop(one.jobId) }}
        />
      ))}
    </div>
  );
}

/** The toolbar on a line of its own; on a phone after the menu and the logo. */
function TopLine(props: {
  isPhone: boolean;
  isWide: boolean;
  menu: ReactNode;
  children: ReactNode;
}) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: "var(--space-sm)",
        marginBlockEnd: "var(--space-md)",
        paddingBlockStart: props.isWide ? "var(--space-md)" : 0,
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
        {props.isPhone ? (
          <>
            {props.menu}
            <AppLogo collapsed />
          </>
        ) : null}
      </div>
      {props.children}
    </div>
  );
}

/** The page over its background, with the toolbar on its title's line or on one of its own. */
function PageArea({
  isPhone,
  isWide,
  hasTabs,
  menu,
  toolbar,
  alerts,
  children,
}: {
  isPhone: boolean;
  /** The new look: all of the window, and the page's top touches the window's (B952). */
  isWide: boolean;
  /** The bar at the foot is there: it has the menu. */
  hasTabs: boolean;
  menu: ReactNode;
  toolbar: ReactNode;
  alerts: ReactNode;
  children: ReactNode;
}) {
  // How many page headers draw the toolbar now: none, and the shell gives it a line of its own.
  const [headers, setHeaders] = useState(0);
  const claim = useCallback(() => {
    setHeaders((count) => count + 1);
    return () => setHeaders((count) => count - 1);
  }, []);
  const room = isPhone ? "var(--space-lg)" : "var(--space-xl)";
  return (
    <main
      className="shell-page"
      style={{
        flex: 1,
        minInlineSize: 0,
        // Each side in every look: with `padding` and one side, that side is lost when the look changes.
        paddingInline: room,
        paddingBlockStart: isWide ? 0 : room,
        paddingBlockEnd: hasTabs ? TAB_BAR_ROOM : room,
        // The background fills it.
        position: "relative",
      }}
    >
      <PageBackground isPhone={isPhone} />
      {/* Placed, so it is over the background. No layer of its own: a page's drawer goes over the sidebar. */}
      <div
        style={{
          position: "relative",
          maxInlineSize: isWide ? "none" : CONTENT_MAX_WIDTH,
          marginInline: "auto",
        }}
      >
        {alerts}
        {/* A phone has no room by the title: the toolbar is its own line, after the menu. The bell alone has. */}
        {(isPhone && !hasTabs) || headers === 0 ? (
          <TopLine isPhone={isPhone} isWide={isWide} menu={hasTabs ? null : menu}>
            {toolbar}
          </TopLine>
        ) : null}
        <PageToolbar value={isPhone && !hasTabs ? null : { toolbar, claim, isCorner: hasTabs }}>
          {children}
        </PageToolbar>
      </div>
    </main>
  );
}

/**
 * The frame of every owner page (ADR 0016, v4 B344): sidebar, toolbar and the content area. On a
 * phone the sidebar is behind the toolbar's menu button (B415), in the new look behind More in the
 * bar at the foot (B950).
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
  /** Asked by the layout, so the frame needs no settings. */
  isNewLook?: boolean;
  /** Opens an address of the app; without it there is no Find (B911). */
  onGo?: ((href: string) => void) | undefined;
  children: ReactNode;
}) {
  const { collapsed, toggle, itemPicked } = useSidebarCollapsed();
  const phone = usePhoneWindow();
  const hasTabs = phone && isNewLook;
  // Mounted only while open: its draft lives in the tab, not here.
  const [newJob, setNewJob] = useState<{
    customer?: NewJobCustomer | undefined;
    slot?: NewJobSlot | undefined;
    businessId?: string | undefined;
  } | null>(null);
  const messages = useSay();
  const closed = useRef<Parameters<NonNullable<typeof messages>["show"]>[0] | null>(null);
  const openNewJob = useCallback(
    (customer?: NewJobCustomer, slot?: NewJobSlot, businessId?: string) => {
      // Undo over an open form would be written over by its next letter.
      if (closed.current) messages?.clear(closed.current);
      closed.current = null;
      setNewJob({ customer, slot, businessId });
    },
    [messages],
  );
  const closeNewJob = useCallback(() => setNewJob(null), []);
  const sayClosed = (bringBack: () => string) => {
    closed.current = {
      title: t("newJob.closed"),
      tone: "neutral",
      action: {
        label: t("newJob.closed.undo"),
        onPress: () => openNewJob(undefined, undefined, bringBack()),
      },
    };
    messages?.show(closed.current);
  };
  const { lateJobs, dropLate, addLate } = useLateJobs();
  const canCreate = firstBusinessWith(businesses, ["job.create"]) !== null;
  useNewJobFile(canCreate);
  const { openFind, find } = useFind({
    businesses,
    onGo: isNewLook ? onGo : undefined,
    onNewJob: canCreate ? openNewJob : null,
  });
  useTabTitle(pathname);
  const menu = {
    pathname,
    businesses,
    onFind: openFind,
    onLogOut: account?.logOut,
    isNewLook,
  };
  // New job and the bell, on the page's title line (design v4 327:2679).
  const toolbar = (
    <Toolbar
      pathname={pathname}
      phone={phone}
      isNewLook={isNewLook}
      onNewJob={canCreate && !hasTabs ? () => openNewJob() : null}
    />
  );
  return (
    <div
      style={{
        display: "flex",
        minBlockSize: isNewLook ? "100dvh" : "100vh",
        background: "var(--color-bg-page)",
        color: "var(--color-ink)",
        fontFamily: "var(--font-family)",
      }}
    >
      {phone ? null : (
        <WebSidebar {...menu} collapsed={collapsed} onToggle={toggle} onItemPicked={itemPicked} />
      )}
      <PageArea
        isPhone={phone}
        isWide={isNewLook && !phone}
        hasTabs={hasTabs}
        menu={<PhoneMenu {...menu} />}
        toolbar={toolbar}
        alerts={
          <Alerts isLogOutFailed={account?.failed ?? false} late={lateJobs} onDrop={dropLate} />
        }
      >
        <NewJobOpener value={openNewJob}>{children}</NewJobOpener>
      </PageArea>
      {hasTabs ? <PhoneTabs {...menu} onNewJob={canCreate ? () => openNewJob() : null} /> : null}
      {find}
      {newJob ? (
        <NewJobDrawer
          businesses={businesses}
          customer={newJob.customer}
          slot={newJob.slot}
          businessId={newJob.businessId}
          isNewLook={isNewLook}
          onClose={closeNewJob}
          onCleared={sayClosed}
          onLate={addLate}
        />
      ) : null}
    </div>
  );
}
