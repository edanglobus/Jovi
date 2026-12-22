// Spec: agent-os/specs/2026-12-22-2011-phone-primitives. Types only: `pnpm typecheck` is what fails
// here, vitest runs the file but does not look at types.
import type { ComponentProps } from "react";
import { describe, expectTypeOf, it } from "vitest";
import type * as phone from "./index";
import type * as web from "./web";

describe("types of @jovi/ui", () => {
  it("Given the types ButtonVariant, ButtonSize, BadgeTone and AvatarSize of both doors, then they are the same (typecheck fails when they differ)", () => {
    expectTypeOf<phone.ButtonVariant>().toEqualTypeOf<web.ButtonVariant>();
    expectTypeOf<phone.ButtonSize>().toEqualTypeOf<web.ButtonSize>();
    expectTypeOf<phone.BadgeTone>().toEqualTypeOf<web.BadgeTone>();
    expectTypeOf<phone.AvatarSize>().toEqualTypeOf<web.AvatarSize>();
  });

  it("Given a new phone component, when className is passed, then typecheck fails", () => {
    expectTypeOf<ComponentProps<typeof phone.Button>>().not.toHaveProperty("className");
    expectTypeOf<ComponentProps<typeof phone.Badge>>().not.toHaveProperty("className");
    expectTypeOf<ComponentProps<typeof phone.Input>>().not.toHaveProperty("className");
    expectTypeOf<ComponentProps<typeof phone.Checkbox>>().not.toHaveProperty("className");
    expectTypeOf<ComponentProps<typeof phone.Avatar>>().not.toHaveProperty("className");
    expectTypeOf<ComponentProps<typeof phone.Segmented>>().not.toHaveProperty("className");
    expectTypeOf<ComponentProps<typeof phone.Card>>().not.toHaveProperty("className");
    expectTypeOf<ComponentProps<typeof phone.GroupCard>>().not.toHaveProperty("className");
    expectTypeOf<ComponentProps<typeof phone.ListRow>>().not.toHaveProperty("className");
  });

  it("Given @jovi/ui, then LegacyButton has the props, variants and sizes Button had before", () => {
    type Before = {
      label: string;
      onPress: () => void;
      variant?: "primary" | "accent" | "tinted" | "ghost" | "destructive" | "outline";
      size?: "large" | "medium" | "small";
      disabled?: boolean;
      loading?: boolean;
      accessibilityLabel?: string;
    };

    expectTypeOf<ComponentProps<typeof phone.LegacyButton>>().toEqualTypeOf<Before>();
    expectTypeOf<phone.LegacyButtonProps>().toEqualTypeOf<Before>();
    expectTypeOf<phone.LegacyButtonVariant>().toEqualTypeOf<NonNullable<Before["variant"]>>();
    expectTypeOf<phone.LegacyButtonSize>().toEqualTypeOf<NonNullable<Before["size"]>>();
  });
});
