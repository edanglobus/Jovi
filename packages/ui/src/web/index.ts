// Public API of @jovi/ui/web, the owner web's UI door (ADR 0022). Vendor code (shadcn on Base UI,
// TanStack Table, Lucide) stays behind it; apps import only from here. Primitives come in B342.
export { cn } from "./cn";
export { Icon, type IconName, type IconProps } from "./Icon";
