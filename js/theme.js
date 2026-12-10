const STORAGE_KEY = 'color-scheme';

export function initThemeControls() {
  const meta = document.querySelector('meta[name="color-scheme"]');
  const buttons = [...document.querySelectorAll('[data-theme-choice]')];

  function getStoredChoice() {
    try {
      const val = localStorage.getItem(STORAGE_KEY);
      return val === 'light' || val === 'dark' ? val : 'system';
    } catch {
      return 'system';
    }
  }

  function applyChoice(choice) {
    const metaValue = choice === 'light' || choice === 'dark' ? choice : 'light dark';
    if (meta) {
      meta.content = metaValue;
    }

    for (const btn of buttons) {
      const active = btn.dataset.themeChoice === choice;
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    }
  }

  function setChoice(choice) {
    try {
      if (choice === 'system') {
        localStorage.removeItem(STORAGE_KEY);
      } else {
        localStorage.setItem(STORAGE_KEY, choice);
      }
    } catch {
      // Ignore storage errors if blocked
    }
    applyChoice(choice);
  }

  for (const btn of buttons) {
    btn.addEventListener('click', () => {
      setChoice(btn.dataset.themeChoice || 'system');
    });
  }

  window.addEventListener('storage', (event) => {
    if (event.key === STORAGE_KEY) {
      applyChoice(getStoredChoice());
    }
  });

  applyChoice(getStoredChoice());
}
