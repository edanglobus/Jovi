// The look (B672) and the background (B673) before the first paint, so nothing flashes. Runs before
// the app and can't import it: the keys, the words and the light pages are written here again.
// use-look-on-page.test.ts and router.test.ts fail when they differ from the app's.
(() => {
  // A blocked storage or question gives the default, and the other choice still shows.
  const ask = (question) => {
    try {
      return question();
    } catch {
      return null;
    }
  };
  const lightPages = ["/log-in", "/create-account", "/join", "/terms", "/privacy"];
  const page = document.documentElement.dataset;
  page.look = "light";
  page.background = "clean";
  if (lightPages.includes(location.pathname)) return;
  const look = ask(() => localStorage.getItem("jovi.look"));
  const isDark =
    look === "dark" ||
    (look === "device" && ask(() => matchMedia("(prefers-color-scheme: dark)").matches));
  if (isDark) page.look = "dark";
  const background = ask(() => localStorage.getItem("jovi.background"));
  const backgrounds = [
    "street",
    "road",
    "workshop",
    "town",
    "lights",
    "kites",
    "close",
    "sky",
    "sand",
    "sage",
  ];
  if (backgrounds.includes(background)) page.background = background;
  // Clean in the new look (B894): the app keeps which look it showed, as only it knows the setting.
  else if (ask(() => localStorage.getItem("jovi.new-look-shown")) === "on")
    page.background = "servlex";
})();
