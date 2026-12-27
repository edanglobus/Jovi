// Owner web shell (B99, v4 look B344): sidebar + content area every owner page hangs on, its sections and
// the placeholder and not found pages.
export { AppShell } from "./components/AppShell";
export { ShellLayout } from "./components/ShellLayout";
export { WebSidebar } from "./components/WebSidebar";
export { useNarrowWindow, usePhoneWindow } from "./hooks/use-narrow-window";
export {
  activeSection,
  menuPath,
  NAV_SECTIONS,
  type NavPlace,
  type NavSection,
  type SectionKey,
  toggleCollapsed,
  visibleSections,
} from "./nav";
export { ComingSoonPage, NotFoundPage } from "./pages/shell-pages";
