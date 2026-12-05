// Live GitHub stats for the "Code" section: /api/github
// Reads only public pages and the public GitHub API, no key needed. Answers are kept for an hour.
//  - the contribution calendar (last 12 months) from github.com/users/<name>/contributions
//  - public repos, followers, stars and top languages from api.github.com
//  - the newest public push, from the public events feed
const USER = 'Exolotis';
const GH = { 'User-Agent': 'prasanna-lol-site', Accept: 'application/vnd.github+json' };

async function calendar() {
  const html = await (await fetch('https://github.com/users/' + USER + '/contributions', { headers: { 'User-Agent': GH['User-Agent'] } })).text();
  const total = Number(((html.match(/([\d,]+)\s+contributions\s+in the last year/) || [])[1] || '0').replace(/,/g, ''));
  // each day cell: its date and shade (0 to 4); its tooltip says how many contributions it had
  const counts = {};
  for (const m of html.matchAll(/for="(contribution-day-component-[\d-]+)"[^>]*>([^<]*)</g)) { const n = (m[2].match(/^(\d+) contribution/) || [])[1]; counts[m[1]] = n ? Number(n) : 0; }
  const days = [];
  for (const m of html.matchAll(/data-date="(\d{4}-\d{2}-\d{2})" id="(contribution-day-component-[\d-]+)" data-level="(\d)"/g)) days.push([m[1], Number(m[3]), counts[m[2]] || 0]);
  days.sort((a, b) => a[0] < b[0] ? -1 : 1);
  return { total, days };
}

// the whole account, public and private, through GitHub's GraphQL API (only when a token is set)
async function everything() {
  const q = `{ viewer {
    contributionsCollection { contributionCalendar { totalContributions weeks { contributionDays { date contributionCount contributionLevel } } } }
    repositories(first: 100, ownerAffiliations: OWNER, orderBy: {field: PUSHED_AT, direction: DESC}) { totalCount nodes { name isPrivate pushedAt primaryLanguage { name } } } } }`;
  const r = await fetch('https://api.github.com/graphql', { method: 'POST', headers: { ...GH, Authorization: 'Bearer ' + process.env.GITHUB_TOKEN }, body: JSON.stringify({ query: q }) });
  const v = (await r.json()).data.viewer, cal = v.contributionsCollection.contributionCalendar;
  const LEVEL = { NONE: 0, FIRST_QUARTILE: 1, SECOND_QUARTILE: 2, THIRD_QUARTILE: 3, FOURTH_QUARTILE: 4 };
  const days = cal.weeks.flatMap(w => w.contributionDays).map(d => [d.date, LEVEL[d.contributionLevel] || 0, d.contributionCount]);
  let best = 0, run = 0; days.forEach(d => { run = d[2] > 0 ? run + 1 : 0; best = Math.max(best, run); });
  let now = 0; for (let i = days.length - 1; i >= 0; i--) { if (days[i][2] > 0) now++; else if (i < days.length - 1 || now > 0) break; }
  const langs = {}; v.repositories.nodes.forEach(n => { if (n.primaryLanguage) langs[n.primaryLanguage.name] = (langs[n.primaryLanguage.name] || 0) + 1; });
  const top = v.repositories.nodes[0];
  return {
    total: cal.totalContributions, days, streak: now, best, repos: v.repositories.totalCount, all: true,
    languages: Object.entries(langs).sort((a, b) => b[1] - a[1]).slice(0, 4).map(l => l[0]),
    last: top ? { repo: top.isPrivate ? 'a private repo' : top.name, at: top.pushedAt } : null
  };
}

module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  const send = (body, seconds) => { res.setHeader('Cache-Control', 'public, s-maxage=' + seconds + ', stale-while-revalidate=86400'); res.end(JSON.stringify(body)); };
  try {
    const [cal, user, repos, events] = await Promise.all([
      calendar(),
      fetch('https://api.github.com/users/' + USER, { headers: GH }).then(r => r.ok ? r.json() : {}),
      fetch('https://api.github.com/users/' + USER + '/repos?per_page=100&sort=pushed', { headers: GH }).then(r => r.ok ? r.json() : []),
      fetch('https://api.github.com/users/' + USER + '/events/public?per_page=30', { headers: GH }).then(r => r.ok ? r.json() : [])
    ]);
    const own = Array.isArray(repos) ? repos.filter(r => !r.fork) : [];
    const langs = {}; own.forEach(r => { if (r.language) langs[r.language] = (langs[r.language] || 0) + 1; });
    const push = Array.isArray(events) ? events.find(e => e.type === 'PushEvent') : null;
    // longest run of days in a row with at least one contribution, and the run going on now
    let best = 0, run = 0; cal.days.forEach(d => { run = d[2] > 0 || d[1] > 0 ? run + 1 : 0; best = Math.max(best, run); });
    let now = 0; for (let i = cal.days.length - 1; i >= 0; i--) { const on = cal.days[i][2] > 0 || cal.days[i][1] > 0; if (on) now++; else if (i < cal.days.length - 1 || now > 0) break; }
    const out = {
      user: USER, url: 'https://github.com/' + USER,
      total: cal.total, days: cal.days, streak: now, best,
      repos: user.public_repos || own.length, followers: user.followers || 0,
      stars: own.reduce((s, r) => s + (r.stargazers_count || 0), 0),
      languages: Object.entries(langs).sort((a, b) => b[1] - a[1]).slice(0, 4).map(l => l[0]),
      last: push ? { repo: push.repo.name.replace(USER + '/', ''), at: push.created_at } : null
    };
    // With a read-only GITHUB_TOKEN set in Vercel, count the whole account, private repos too.
    // Private repo names are never shown: they appear only as "a private repo".
    if (process.env.GITHUB_TOKEN) Object.assign(out, await everything().catch(() => ({})));
    send(out, 3600);
  } catch (e) { send({ none: true }, 300); }
};
