// On tablets and short windows (rig.css, "Tablets and short windows") the menu leaves the side of the page, which
// gives its room to the work, and opens over it from the button at the top. The button carries the page's name.

const NAMES = { live: 'Editor', models: 'NAMs & IRs', presets: 'Presets', setlists: 'Setlists', controller: 'Controller', looper: 'Looper', harmony: 'Harmony', study: 'Study', community: 'Community', firmware: 'Firmware', about: 'About & credits' };

export function menuDrawer(doc = document) {
  const button = doc.getElementById('menu'), side = doc.querySelector('.sidebar'), back = doc.getElementById('menu-back');
  if (!button || !side || !back) return { page() { } };
  const set = on => { doc.body.classList.toggle('menuopen', on); button.setAttribute('aria-expanded', String(on)); };
  const open = () => doc.body.classList.contains('menuopen');
  button.onclick = () => { set(!open()); if (open()) side.querySelector('a.active')?.focus(); };
  back.onclick = () => set(false);
  side.addEventListener('click', e => { if (e.target.closest('a')) set(false); });
  doc.addEventListener('keydown', e => { if (e.key === 'Escape' && open()) { set(false); button.focus(); } });
  return { page(view) { doc.getElementById('menu-name').textContent = NAMES[view] || NAMES.live; set(false); } };
}
/** What a tutorial points at for something in the menu: the thing itself, or the button while the menu is put away. */
export const inMenu = sel => { const b = document.getElementById('menu'); return b?.getClientRects().length ? b : document.querySelector(sel); };
