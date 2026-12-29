/** The 3D picture of an empty or error page (B919), by its file: "jobs"; undefined when it has none. */
export const pictureOf = (root: ParentNode): string | undefined =>
  [...root.querySelectorAll<HTMLElement>("[style]")]
    .map(({ style }) => /\/([\w-]+?)(?:-[\w-]{8})?\.webp/.exec(style.backgroundImage)?.[1])
    .find(Boolean);
