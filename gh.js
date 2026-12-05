/* The "Code" section: live GitHub stats from /api/github (refreshed hourly).
   Draws the last year of contributions as a grid, plus a few numbers. Hidden if the data can't load. */
(() => {
  const box = document.getElementById('code'); if (!box) return;
  const $ = s => box.querySelector(s);
  const fmt = n => Number(n || 0).toLocaleString('en-IN');
  const ago = iso => { const m = Math.round((Date.now() - new Date(iso)) / 60000); if (m < 60) return m + ' min ago'; const h = Math.round(m / 60); if (h < 24) return h + (h === 1 ? ' hour ago' : ' hours ago'); const d = Math.round(h / 24); return d + (d === 1 ? ' day ago' : ' days ago'); };
  fetch('/api/github').then(r => r.json()).then(g => {
    if (!g || g.none || !g.days) return;
    // the grid: one column per week, Sunday at the top, like GitHub's own
    const grid = $('.ghgrid'); grid.textContent = '';
    const first = new Date(g.days[0][0] + 'T00:00:00Z').getUTCDay();
    for (let i = 0; i < first; i++) { const s = document.createElement('i'); s.className = 'pad'; grid.appendChild(s); }
    g.days.forEach(([date, level, n]) => {
      const c = document.createElement('i'); c.className = 'l' + level;
      c.title = (n ? n + (n === 1 ? ' contribution' : ' contributions') : 'No contributions') + ' on ' + new Date(date + 'T00:00:00Z').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
      grid.appendChild(c);
    });
    $('[data-k=total]').textContent = fmt(g.total);
    $('[data-k=repos]').textContent = fmt(g.repos);
    if (g.all) { $('[data-k=repolabel]').textContent = 'repos, private ones too'; const note = box.querySelector('.ghnote'); if (note) note.hidden = true; }
    $('[data-k=best]').textContent = fmt(g.best);
    $('[data-k=streak]').textContent = fmt(g.streak);
    $('[data-k=langs]').textContent = (g.languages || []).join(', ') || 'Mostly private';
    if (g.last) $('[data-k=last]').textContent = 'Last push: ' + g.last.repo + ', ' + ago(g.last.at);
    box.hidden = false;
    requestAnimationFrame(() => grid.scrollLeft = grid.scrollWidth);   // newest weeks in view on phones
  }).catch(() => {});
})();
