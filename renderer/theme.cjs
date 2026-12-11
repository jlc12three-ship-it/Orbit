const themes = new Map([
  ['slate', 'Slate'],
  ['midnight', 'Midnight'],
  ['light', 'Light'],
]);
const preference = 'orbit-desktop-theme';

document.addEventListener('DOMContentLoaded', () => {
  const settings = [...document.querySelectorAll('dialog.dialog194')]
    .find(dialog => dialog.querySelector('h3')?.textContent === 'Settings');
  const closeForm = settings?.querySelector('form[method="dialog"]');
  if (!closeForm) return;

  const stylesheet = document.createElement('link');
  stylesheet.rel = 'stylesheet';
  stylesheet.href = new URL('theme.css', document.URL).href;
  document.head.append(stylesheet);

  const label = document.createElement('label');
  label.className = 'orbit-theme-setting';
  label.append('Theme');

  const select = document.createElement('select');
  for (const [value, title] of themes) select.add(new Option(title, value));
  label.append(select);
  closeForm.before(label);

  let saved;
  try {
    saved = localStorage.getItem(preference);
  } catch {
    // Orbit can change the theme for this session when storage is unavailable.
  }

  select.value = themes.has(saved) ? saved : 'slate';
  document.documentElement.dataset.orbitTheme = select.value;
  select.addEventListener('change', () => {
    document.documentElement.dataset.orbitTheme = select.value;
    try {
      localStorage.setItem(preference, select.value);
    } catch {
      // Keep the selected theme active for the current window.
    }
  });
});
