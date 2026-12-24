// The looks a business can choose in Profile. Their colours and shapes are in styles.css.
// Keep the ids in sync with server/models.js
const themes = [
  { id: 'bright', name: 'Bright board', text: 'Friendly colours, with posts in a column for each channel', bar: '#0c447c' },
  { id: 'night', name: 'Night studio', text: 'Dark background with large pictures', bar: '#1b1c23' },
  { id: 'magazine', name: 'Magazine', text: 'Black and white, with elegant headings and simple lists', bar: '#ffffff' },
];

const KEY = 'velquista-theme';

export const themeOf = (id) => themes.find((theme) => theme.id === id) || themes[0];

export const applyTheme = (id) => {
  const theme = themeOf(id);
  document.documentElement.dataset.theme = theme.id;
  const bar = document.querySelector('meta[name="theme-color"]');
  if (bar) bar.content = theme.bar;
  try {
    localStorage.setItem(KEY, theme.id);
  } catch (error) {
    // Storage can be blocked. The choice is still saved with the account.
  }
};

// Used until the account has loaded, and on the login pages
export const applySavedTheme = () => {
  let saved;
  try {
    saved = localStorage.getItem(KEY);
  } catch (error) {
    saved = null;
  }
  applyTheme(saved);
};

export default themes;
