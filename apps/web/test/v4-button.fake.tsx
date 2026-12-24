// Which v4 `Button` a drawn button is (B588). Never shipped. Compared with the real one of
// `@jovi/ui/web`, so a restyle of the kit changes no test here.
import { Button, type ButtonProps } from "@jovi/ui/web";
import { renderToStaticMarkup } from "react-dom/server";

const VARIANTS = ["primary", "secondary", "tertiary", "destructive"] as const;

const classesOf = (variant: ButtonProps["variant"]) =>
  (
    /class="([^"]*)"/.exec(
      renderToStaticMarkup(
        <Button variant={variant} size="sm">
          x
        </Button>,
      ),
    )?.[1] ?? ""
  )
    .replaceAll("&amp;", "&")
    .split(" ");

/** The variant of a small v4 button; "old" for any other look, "missing" for no button. */
export function variantOf(button: Element | null | undefined) {
  if (!button) return "missing";
  if (button.hasAttribute("style")) return "old";
  return (
    VARIANTS.find((variant) =>
      classesOf(variant).every((name) => button.classList.contains(name)),
    ) ?? "old"
  );
}
