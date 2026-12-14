// Owner web shell (B99): sidebar + content area every owner page hangs on, its sections and
// the placeholder and not found pages.
export { AppShell } from "./components/AppShell";
export { ShellLayout } from "./components/ShellLayout";
export { WebSidebar } from "./components/WebSidebar";
export {
  activeSection,
  NAV_SECTIONS,
  type NavGroup,
  type NavSection,
  type SectionKey,
  toggleCollapsed,
  visibleSections,
} from "./nav";
export { ComingSoonPage, NotFoundPage } from "./pages/shell-pages";
