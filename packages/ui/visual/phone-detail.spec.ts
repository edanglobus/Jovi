// Spec: agent-os/specs/2026-12-23-1645-phone-tech-job-page (B378), "Components". On the `iphone` project. Stories:
// phone-detailpage--with-footer (content taller than the screen, "I've arrived" in the footer) and
// phone-headcard--tech-job (Directions, Call, Text). Their pictures: stories.spec.ts.
import { expect, test } from "@playwright/test";
import { box, open } from "./phone-page";

test("Given `DetailPage` with a footer, then the footer stays in place while the content scrolls", async ({
  page,
}) => {
  await open(page, "phone-detailpage--with-footer");
  const button = page.getByRole("button", { name: "I've arrived" });
  const before = await box(button);

  const moved = await page.evaluate(() => {
    const scrolls = [...document.querySelectorAll<HTMLElement>("#storybook-root *")].filter(
      (part) =>
        getComputedStyle(part).overflowY === "auto" && part.scrollHeight > part.clientHeight,
    );
    for (const part of scrolls) part.scrollTop = part.scrollHeight;
    return scrolls.some((part) => part.scrollTop > 0);
  });
  const after = await box(button);

  expect(moved).toBe(true);
  expect(after.y).toBe(before.y);
  await expect(button).toBeInViewport({ ratio: 1 });
});

test("Given `HeadCard` actions, then each is a button with its label, at least 44 high", async ({
  page,
}) => {
  await open(page, "phone-headcard--tech-job");

  for (const name of ["Directions", "Call", "Text"]) {
    const { height } = await box(page.getByRole("button", { name, exact: true }));

    expect(height, name).toBeGreaterThanOrEqual(44);
  }
});
