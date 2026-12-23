/** The first word of a person's name; "" when there is none. */
export const firstNameOf = (name: string | null | undefined): string =>
  name?.trim().split(/\s+/)[0] ?? "";
