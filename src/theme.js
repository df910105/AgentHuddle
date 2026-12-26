// Runs in the head, so that the chosen theme is there before the page is drawn.
try {
  const theme = localStorage.getItem("huddle-theme");
  if (theme === "light" || theme === "dark") document.documentElement.style.colorScheme = theme;
} catch {
  // Storage is blocked: the page follows the system.
}
