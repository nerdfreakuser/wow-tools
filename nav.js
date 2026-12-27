// The site's tabs. To add one: put a new page in this folder with <script src="nav.js"></script>
// as the first thing in its <body>, then add a line here.
const TABS = [
  { page: 'index.html', name: 'Route planner' },
  { page: 'herbs.html', name: 'Herb guide' },
  { page: 'addon.html', name: 'In-game addon' },
  { page: 'skill.html', name: 'Claude skill' },
  { page: 'soon.html', name: 'Coming Soon' }
];
{
  const here = location.pathname.split('/').pop() || 'index.html', nav = document.createElement('nav');
  nav.className = 'sitetabs'; nav.setAttribute('aria-label', 'Site');
  for (const t of TABS) {
    const a = document.createElement('a'); a.href = t.page === 'index.html' ? './' : t.page; a.textContent = t.name;
    if (t.page === here || t.page === here + '.html') a.setAttribute('aria-current', 'page');
    nav.append(a);
  }
  const css = document.createElement('style');
  css.textContent = `.sitetabs{display:flex;gap:6px;padding:8px max(12px,calc(50vw - 612px)) 0;overflow-x:auto;background:linear-gradient(#1b0c04,#2c1608);border-bottom:4px solid #c48b3a;font:700 18px/1.2 Alegreya,Georgia,serif}
.sitetabs a{flex:none;min-height:46px;display:grid;place-items:center;padding:8px 20px;color:#ecd9ac;text-decoration:none;background:linear-gradient(#5a3115,#3a1d0b);border:2px solid #120702;border-bottom:0;border-radius:8px 8px 0 0;box-shadow:inset 0 2px 0 #a9672f}
.sitetabs a:hover{color:#fff}.sitetabs a:focus-visible{outline:3px solid #ffdf86;outline-offset:-5px}
.sitetabs a[aria-current]{background:linear-gradient(#a52f18,#6b1206);color:#ffe08a;box-shadow:inset 0 2px 0 #e0a03a}
@media(max-width:600px){.sitetabs{gap:4px}.sitetabs a{font-size:16px;padding:8px 11px}}`;
  document.head.append(css); document.currentScript.before(nav);
  const on = nav.querySelector('[aria-current]'); if (on) nav.scrollLeft = on.offsetLeft - 12;
}
