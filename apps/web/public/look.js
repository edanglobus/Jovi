// The look before the first paint (B672), so nothing flashes. Runs before the app and can't import
// it: the key, the words and the light pages are written here again. use-look-on-page.test.ts and
// router.test.ts fail when they differ from the app's.
(() => {
  let look = "light";
  try {
    const lightPages = ["/log-in", "/create-account", "/join", "/terms", "/privacy"];
    const saved = localStorage.getItem("jovi.look");
    const isDark =
      saved === "dark" ||
      (saved === "device" && matchMedia("(prefers-color-scheme: dark)").matches);
    if (isDark && !lightPages.includes(location.pathname)) look = "dark";
  } catch {
    // Storage is blocked: Light.
  }
  document.documentElement.dataset.look = look;
})();
