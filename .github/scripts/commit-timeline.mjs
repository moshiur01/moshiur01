// Builds an animated "commit timeline" SVG from the last year of GitHub contributions.
// Usage: GITHUB_TOKEN=... node commit-timeline.mjs <username> <out.svg>
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const [user = 'moshiur01', out = 'dist/commit-timeline.svg'] = process.argv.slice(2);
const token = process.env.GITHUB_TOKEN;
if (!token) throw new Error('GITHUB_TOKEN is required');

const query = `query($login:String!){user(login:$login){contributionsCollection{contributionCalendar{
  totalContributions weeks{contributionDays{contributionCount date}}}}}}`;
const res = await fetch('https://api.github.com/graphql', {
  method: 'POST',
  headers: { Authorization: `bearer ${token}`, 'Content-Type': 'application/json', 'User-Agent': 'commit-timeline' },
  body: JSON.stringify({ query, variables: { login: user } }),
});
const json = await res.json();
if (!json.data?.user) throw new Error(`GraphQL error: ${JSON.stringify(json.errors ?? json)}`);
const cal = json.data.user.contributionsCollection.contributionCalendar;

const weeks = cal.weeks.map((w) => ({
  total: w.contributionDays.reduce((s, d) => s + d.contributionCount, 0),
  start: w.contributionDays[0].date,
}));
const days = cal.weeks.flatMap((w) => w.contributionDays);
let longest = 0, run = 0;
for (const d of days) { run = d.contributionCount > 0 ? run + 1 : 0; longest = Math.max(longest, run); }
const best = weeks.reduce((m, w) => (w.total > m.total ? w : m), weeks[0]);
const max = Math.max(1, best.total);

// ---- layout ---------------------------------------------------------------
const W = 1200, H = 380, L = 56, R = W - 56;
const LIME = '#9EFF6A', INK = '#F2F5F0', BG = '#06100D';
const MONO = `ui-monospace,SFMono-Regular,Menlo,Consolas,'Liberation Mono',monospace`;
const DISPLAY = `'Bahnschrift','DIN Condensed','Arial Narrow','Roboto Condensed',sans-serif`;
const ax0 = 380, ax1 = R, top = 112, base = 300;
const step = (ax1 - ax0) / weeks.length, bw = Math.max(4, step * 0.58);
const ease = 'calcMode="spline" keySplines="0.32 0.72 0 1" keyTimes="0;1"';
const fmt = (n) => n.toLocaleString('en-US');

const bars = weeks.map((w, i) => {
  const x = ax0 + i * step + (step - bw) / 2;
  const h = w.total ? Math.max(6, Math.sqrt(w.total / max) * (base - top)) : 3;
  const op = w.total ? (0.35 + 0.65 * Math.sqrt(w.total / max)).toFixed(2) : '0.18';
  const fill = w.total ? LIME : INK;
  const t = (0.4 + i * 0.025).toFixed(3);
  return `<rect x="${x.toFixed(1)}" y="${base}" width="${bw.toFixed(1)}" height="0" rx="${(bw / 2).toFixed(1)}" fill="${fill}" fill-opacity="${op}">` +
    `<animate attributeName="height" from="0" to="${h.toFixed(1)}" dur=".9s" begin="${t}s" fill="freeze" ${ease}/>` +
    `<animate attributeName="y" from="${base}" to="${(base - h).toFixed(1)}" dur=".9s" begin="${t}s" fill="freeze" ${ease}/></rect>`;
}).join('');

// month ticks
const months = [];
weeks.forEach((w, i) => {
  const d = new Date(w.start + 'T00:00:00Z');
  const prev = i ? new Date(weeks[i - 1].start + 'T00:00:00Z') : null;
  if (!prev || prev.getUTCMonth() !== d.getUTCMonth()) {
    const x = ax0 + i * step;
    if (x < ax1 - 30) months.push(`<path d="M${x.toFixed(1)},${base + 8}v6" stroke="${INK}" stroke-opacity=".3"/>` +
      `<text x="${(x + 4).toFixed(1)}" y="${base + 28}">${d.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' }).toUpperCase()}</text>`);
  }
});

const bestLabel = new Date(best.start + 'T00:00:00Z').toLocaleString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }).toUpperCase();
const stat = (y, num, label, delay) => `<g opacity="0">
    <animate attributeName="opacity" from="0" to="1" dur=".6s" begin="${delay}s" fill="freeze"/>
    <animateTransform attributeName="transform" type="translate" from="0 12" to="0 0" dur=".7s" begin="${delay}s" fill="freeze" ${ease}/>
    <text x="${L}" y="${y}" font-family="${DISPLAY}" font-weight="700" font-size="44" fill="${LIME}">${num}</text>
    <text x="${L + 2}" y="${y + 22}" font-family="${MONO}" font-size="12" letter-spacing="1.6" fill="${INK}" fill-opacity=".6">${label}</text>
  </g>`;

const grid = [];
for (let x = 0; x <= W; x += 60) grid.push(`<path d="M${x},0V${H}"/>`);
for (let y = 0; y <= H; y += 60) grid.push(`<path d="M0,${y}H${W}"/>`);

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${fmt(cal.totalContributions)} contributions in the last year">
<defs>
  <clipPath id="card"><rect width="${W}" height="${H}" rx="22"/></clipPath>
  <radialGradient id="glow"><stop offset="0" stop-color="${LIME}" stop-opacity=".35"/><stop offset="1" stop-color="${BG}" stop-opacity="0"/></radialGradient>
  <linearGradient id="head" x1="0" x2="1"><stop offset="0" stop-color="${LIME}" stop-opacity="0"/><stop offset="1" stop-color="${LIME}" stop-opacity=".22"/></linearGradient>
</defs>
<g clip-path="url(#card)">
  <rect width="${W}" height="${H}" fill="${BG}"/>
  <ellipse cx="760" cy="300" rx="520" ry="220" fill="url(#glow)"/>
  <g stroke="#FFFFFF" stroke-opacity=".045">${grid.join('')}</g>

  <g font-family="${MONO}" font-size="15" letter-spacing="2" fill="${INK}" fill-opacity=".72">
    <text x="${L}" y="54">COMMIT TIMELINE</text>
    <text x="${W / 2}" y="54" text-anchor="middle">LAST 52 WEEKS</text>
    <text x="${R}" y="54" text-anchor="end">@${user.toUpperCase()}</text>
  </g>
  <circle cx="${W / 2 - 92}" cy="49" r="4.5" fill="${LIME}"><animate attributeName="opacity" values="1;.25;1" dur="1.6s" repeatCount="indefinite"/></circle>
  <path d="M${L},74H${R}" stroke="${INK}" stroke-opacity=".16"/>
  <path d="M${L},74H${R}" stroke="${LIME}" stroke-width="1.5" stroke-dasharray="${R - L}" stroke-dashoffset="${R - L}">
    <animate attributeName="stroke-dashoffset" from="${R - L}" to="0" dur="1.4s" fill="freeze" ${ease}/></path>

  ${stat(150, fmt(cal.totalContributions), 'CONTRIBUTIONS', 0.3)}
  ${stat(230, `${longest}<tspan font-size="22" dx="6">DAYS</tspan>`, 'LONGEST STREAK', 0.45)}
  ${stat(310, `${best.total}`, `BEST WEEK / ${bestLabel}`, 0.6)}
  <path d="M${ax0 - 36},104V${base + 20}" stroke="${INK}" stroke-opacity=".12"/>

  <path d="M${ax0},${base + 0.5}H${ax1}" stroke="${INK}" stroke-opacity=".25"/>
  ${bars}
  <g font-family="${MONO}" font-size="12" letter-spacing="1.2" fill="${INK}" fill-opacity=".45">${months.join('')}</g>

  <g>
    <rect x="-120" y="${top - 18}" width="120" height="${base - top + 18}" fill="url(#head)"/>
    <path d="M0,${top - 18}V${base + 4}" stroke="${LIME}" stroke-width="2"/>
    <circle cx="0" cy="${top - 18}" r="5" fill="${LIME}"/>
    <animateTransform attributeName="transform" type="translate" values="${ax0} 0;${ax1} 0;${ax1} 0" keyTimes="0;.85;1" dur="7s" begin="2s" repeatCount="indefinite"/>
    <animate attributeName="opacity" values="0;1;1;0;0" keyTimes="0;.05;.8;.85;1" dur="7s" begin="2s" repeatCount="indefinite"/>
    <set attributeName="opacity" to="0"/>
  </g>
</g>
<rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="22" fill="none" stroke="#FFFFFF" stroke-opacity=".08"/>
</svg>`;

mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, svg);
console.log(`total=${cal.totalContributions} longest=${longest} best=${best.total} weeks=${weeks.length}`);
