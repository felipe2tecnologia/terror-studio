// Terror Studio web: the skin of the drawn gear and panels (rig.css, [data-skin] on <html>). Terror is the default;
// Frost keeps Frost's own blue. The choice is remembered in this browser. "color" and "colordark" are the painted
// pedals (data-skin="color" data-gear="color", data-palette="dark" for the dark one: color.js, color-shell.css,
// color-kit.css, color.css, color-ui.css, color-dark.css).
const SKINS = ['terror', 'frost', 'vintage', 'noir', 'color', 'colordark'];
const KEY = 'frost.skin';
const OLD = { studio: 'color', real: 'color' };   // skins that were removed: their users get Color
const apply = skin => {
  const d = document.documentElement.dataset, color = skin === 'color' || skin === 'colordark';
  if (color) d.gear = 'color'; else delete d.gear;   // before data-skin: what watches the skin reads both
  if (skin === 'colordark') d.palette = 'dark'; else delete d.palette;
  d.skin = color ? 'color' : skin;
};

export function startSkins() {
  let skin = 'terror';
  try { skin = localStorage.getItem(KEY) || 'terror'; } catch {}
  skin = OLD[skin] || skin;
  if (!SKINS.includes(skin)) skin = 'terror';
  apply(skin);
  const pick = document.getElementById('skin');
  if (!pick) return;
  pick.value = skin;
  pick.addEventListener('change', () => {
    const next = SKINS.includes(pick.value) ? pick.value : 'terror';
    apply(next);
    try { localStorage.setItem(KEY, next); } catch {}
  });
}
