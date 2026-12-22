// Public API of @jovi/ui/web, the owner web's UI door (ADR 0022). Vendor code (shadcn on Base UI,
// TanStack Table, Lucide) stays behind it; apps import only from here. Props: packages/ui/AGENTS.md.
export { Avatar, type AvatarProps, type AvatarSize } from "./Avatar";
export { Badge, type BadgeProps, type BadgeTone } from "./Badge";
export { Button, type ButtonProps, type ButtonSize, type ButtonVariant } from "./Button";
export { Card, type CardProps } from "./Card";
export { Checkbox, type CheckboxProps } from "./Checkbox";
export { cn } from "./cn";
export { Icon, type IconName, type IconProps } from "./Icon";
export { Input, type InputProps } from "./Input";
export { Segmented, type SegmentedOption, type SegmentedProps } from "./Segmented";
