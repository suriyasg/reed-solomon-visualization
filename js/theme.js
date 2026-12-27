// Theme toggle (Light archival default / Dark slate) + master Deep Dives toggle

const THEME_KEY = "rs-viz-theme";

function getStoredTheme() {
  try {
    const val = localStorage.getItem(THEME_KEY);
    return val === "dark" || val === "light" ? val : "light";
  } catch {
    return "light";
  }
}

function setStoredTheme(theme) {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Ignore storage quota or private-mode restrictions.
  }
}

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  const toggleBtn = document.getElementById("theme-toggle");
  if (toggleBtn) {
    const isDark = theme === "dark";
    toggleBtn.setAttribute("aria-pressed", String(isDark));
    toggleBtn.setAttribute(
      "aria-label",
      isDark ? "Switch to light theme" : "Switch to dark theme"
    );
    toggleBtn.title = isDark ? "Switch to light theme" : "Switch to dark theme";
  }
}

function initThemeToggle() {
  applyTheme(getStoredTheme());

  const toggleBtn = document.getElementById("theme-toggle");
  if (!toggleBtn) return;

  toggleBtn.addEventListener("click", () => {
    const next =
      document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    applyTheme(next);
    setStoredTheme(next);
  });
}

function initDeepDiveToggle() {
  const drawers = Array.from(document.querySelectorAll("details.deep-dive"));
  const headerBtn = document.getElementById("deep-dive-toggle");
  const heroBtn = document.getElementById("hero-deep-mode");

  if (drawers.length === 0) return;

  const syncButtons = () => {
    const allOpen = drawers.every((d) => d.open);
    if (headerBtn) {
      headerBtn.setAttribute("aria-pressed", String(allOpen));
      headerBtn.title = allOpen
        ? "Collapse all Under the Hood math & systems notes"
        : "Expand all Under the Hood math & systems notes";
      const fullLabel = headerBtn.querySelector(".btn-label-full");
      if (fullLabel) {
        fullLabel.textContent = allOpen ? "Deep Dives: On" : "Deep Dives";
      }
    }
    if (heroBtn) {
      heroBtn.setAttribute("aria-pressed", String(allOpen));
      heroBtn.textContent = allOpen
        ? "Hide Math & Systems Mode"
        : "Expand Math & Systems Notes";
    }
  };

  const toggleAll = (forceOpen) => {
    const shouldOpen =
      typeof forceOpen === "boolean"
        ? forceOpen
        : !drawers.every((d) => d.open);
    for (const d of drawers) {
      d.open = shouldOpen;
    }
    syncButtons();
  };

  if (headerBtn) {
    headerBtn.addEventListener("click", () => toggleAll());
  }

  if (heroBtn) {
    heroBtn.addEventListener("click", () => {
      const opening = !drawers.every((d) => d.open);
      toggleAll(opening);
      if (opening) {
        const firstDrawer = drawers[0];
        if (firstDrawer) {
          firstDrawer.scrollIntoView({ behavior: "smooth", block: "center" });
        }
      }
    });
  }

  for (const d of drawers) {
    d.addEventListener("toggle", syncButtons);
  }

  syncButtons();
}

initThemeToggle();
initDeepDiveToggle();
