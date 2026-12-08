const vscode = require('vscode');
const { buildSummary, formatDuration, formatShort, isRu } = require('./stats');

let panel = null;

// languageId (VS Code) -> { icon: file in media/icons, color: brand color }
const LANGS = {
  typescript: { icon: 'typescript', color: '#3178c6' },
  typescriptreact: { icon: 'react_ts', color: '#61dafb' },
  javascript: { icon: 'javascript', color: '#e8d44d' },
  javascriptreact: { icon: 'react_ts', color: '#61dafb' },
  python: { icon: 'python', color: '#3776ab' },
  haskell: { icon: 'haskell', color: '#9d7bd8' },
  cabal: { icon: 'cabal', color: '#9d7bd8' },
  rust: { icon: 'rust', color: '#dea584' },
  go: { icon: 'go', color: '#00add8' },
  java: { icon: 'java', color: '#b07219' },
  cpp: { icon: 'cpp', color: '#f34b7d' },
  c: { icon: 'c', color: '#a8b9cc' },
  csharp: { icon: 'csharp', color: '#9b4f96' },
  fsharp: { icon: 'fsharp', color: '#b845fc' },
  php: { icon: 'php', color: '#777bb4' },
  ruby: { icon: 'ruby', color: '#cc342d' },
  swift: { icon: 'swift', color: '#f05138' },
  kotlin: { icon: 'kotlin', color: '#7f52ff' },
  scala: { icon: 'scala', color: '#dc322f' },
  html: { icon: 'html', color: '#e34f26' },
  css: { icon: 'css', color: '#2965f1' },
  scss: { icon: 'scss', color: '#cd6799' },
  less: { icon: 'less', color: '#4a7db8' },
  json: { icon: 'json', color: '#cbcb41' },
  jsonc: { icon: 'json', color: '#cbcb41' },
  markdown: { icon: 'markdown', color: '#6aa9ff' },
  lua: { icon: 'lua', color: '#5b6ec7' },
  r: { icon: 'r', color: '#276dc3' },
  dart: { icon: 'dart', color: '#0175c2' },
  elixir: { icon: 'elixir', color: '#9b6cb8' },
  erlang: { icon: 'erlang', color: '#b83998' },
  clojure: { icon: 'clojure', color: '#5881d8' },
  ocaml: { icon: 'ocaml', color: '#ef7a08' },
  julia: { icon: 'julia', color: '#9558b2' },
  zig: { icon: 'zig', color: '#f7a41d' },
  nim: { icon: 'nim', color: '#ffc200' },
  groovy: { icon: 'groovy', color: '#4298b8' },
  perl: { icon: 'perl', color: '#0298c3' },
  pascal: { icon: 'pascal', color: '#e3d26f' },
  fortran: { icon: 'fortran', color: '#734f96' },
  'objective-c': { icon: 'objective-c', color: '#438eff' },
  'objective-cpp': { icon: 'objective-cpp', color: '#438eff' },
  solidity: { icon: 'solidity', color: '#8a8a8a' },
  shellscript: { icon: 'console', color: '#89e051' },
  powershell: { icon: 'powershell', color: '#5391fe' },
  bat: { icon: 'console', color: '#89e051' },
  vim: { icon: 'vim', color: '#019733' },
  yaml: { icon: 'yaml', color: '#cb171e' },
  toml: { icon: 'toml', color: '#9c4221' },
  xml: { icon: 'xml', color: '#e37933' },
  ini: { icon: 'ini', color: '#8a8a8a' },
  sql: { icon: 'sql', color: '#e38c00' },
  vue: { icon: 'vue', color: '#41b883' },
  svelte: { icon: 'svelte', color: '#ff3e00' },
  dockerfile: { icon: 'docker', color: '#2496ed' },
  makefile: { icon: 'makefile', color: '#6d8086' },
  cmake: { icon: 'cmake', color: '#3d7ab8' },
  tex: { icon: 'tex', color: '#008080' },
  latex: { icon: 'tex', color: '#008080' },
  diff: { icon: 'diff', color: '#f14c4c' },
  plaintext: { icon: 'document', color: '#90a4ae' },
  unknown: { icon: 'document', color: '#90a4ae' },
};
const FALLBACK = { icon: 'document', color: '#90a4ae' };
const ACCENT = '#4daafc';

const lang = (id) => LANGS[id] || FALLBACK;

function iconUri(webview, extensionUri, iconName) {
  return webview.asWebviewUri(
    vscode.Uri.joinPath(extensionUri, 'media', 'icons', iconName + '.svg')
  );
}

function openDashboard(storage, extensionUri) {
  if (panel) {
    panel.reveal();
    refreshDashboard(storage, extensionUri);
    return;
  }
  panel = vscode.window.createWebviewPanel(
    'codeStatsDashboard',
    'Code Stats',
    vscode.ViewColumn.One,
    {
      enableScripts: true,
      retainContextWhenHidden: true,
      localResourceRoots: [vscode.Uri.joinPath(extensionUri, 'media')],
    }
  );
  panel.onDidDispose(() => (panel = null));
  panel.webview.html = render(storage, panel.webview, extensionUri);
}

function refreshDashboard(storage, extensionUri) {
  if (panel) panel.webview.html = render(storage, panel.webview, extensionUri);
}

const esc = (s) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function statCard(label, value, extra = '') {
  return `<div class="card">
    <div class="card-label">${label}</div>
    <div class="card-value">${value}</div>
    ${extra}
  </div>`;
}

function render(storage, webview, extensionUri) {
  const s = buildSummary(storage);
  const ru = isRu();

  const totalLang = s.languagesWeek.reduce((a, l) => a + l.total, 0) || 1;
  const langs = s.languagesWeek.slice(0, 10);

  const langRows = langs
    .map((l) => {
      const meta = lang(l.language);
      const pct = Math.round((l.total / totalLang) * 100);
      return `<div class="row">
        <img class="icon" src="${iconUri(webview, extensionUri, meta.icon)}">
        <span class="row-name">${esc(l.language)}</span>
        <div class="bar"><div class="bar-fill" style="width:${Math.max(pct, 1.5)}%;background:${meta.color}"></div></div>
        <span class="row-val">${formatDuration(l.total)}</span>
        <span class="row-pct">${pct}%</span>
      </div>`;
    })
    .join('');

  const folderUri = iconUri(webview, extensionUri, 'folder');
  const totalProj = s.projectsWeek.reduce((a, p) => a + p.total, 0) || 1;
  const projectRows = s.projectsWeek
    .slice(0, 10)
    .map((p) => {
      const pct = Math.round((p.total / totalProj) * 100);
      const topLang = lang(s.projectLangs[p.project]);
      return `<div class="row">
        <img class="icon" src="${folderUri}">
        <img class="icon icon-lang" src="${iconUri(webview, extensionUri, topLang.icon)}">
        <span class="row-name">${esc(p.project)}</span>
        <div class="bar"><div class="bar-fill" style="width:${Math.max(pct, 1.5)}%"></div></div>
        <span class="row-val">${formatDuration(p.total)}</span>
        <span class="row-pct">${pct}%</span>
      </div>`;
    })
    .join('');

  const data = {
    daily14: s.daily14.map((d) => ({ day: d.day.slice(5), total: d.total })),
    hoursWeek: s.hoursWeek,
    ru,
  };

  const goalBlock =
    s.goalProgress !== null
      ? `<div class="goal"><div class="goal-fill" style="width:${Math.round(
          s.goalProgress * 100
        )}%"></div></div>
         <div class="goal-text">${Math.round(s.goalProgress * 100)}% · ${
          s.goalHours
        } ${ru ? 'ч/день' : 'hr/day'}</div>`
      : '';

  const emptyLang = `<div class="empty">${ru ? 'Пока нет данных — начните кодить!' : 'No data yet — start coding!'}</div>`;

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy"
      content="default-src 'none'; img-src ${webview.cspSource}; style-src 'unsafe-inline'; script-src 'unsafe-inline';">
<style>
  :root {
    --bg-card: var(--vscode-editorWidget-background, #1e1e1e);
    --border: rgba(128,128,128,.18);
    --dim: var(--vscode-foreground);
    --accent: ${ACCENT};
    --pad: 18px;
    --gap: 16px;
  }
  * { box-sizing: border-box; }
  body { font-family: var(--vscode-font-family); color: var(--vscode-foreground);
         padding: 24px 28px; margin: 0; }
  header { display: flex; align-items: baseline; gap: 12px; margin-bottom: 20px; }
  h1 { font-size: 22px; margin: 0; font-weight: 700; color: var(--accent); }
  header .sub { color: var(--vscode-foreground); opacity: .6; font-size: 13px; }
  h2 { font-size: 13px; font-weight: 600; text-transform: uppercase;
       letter-spacing: .08em; opacity: .75; margin: 28px 0 12px; }

  .cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: var(--gap); }
  .card {
    background: var(--bg-card); border: 1px solid var(--border);
    border-radius: 12px; padding: var(--pad);
    border-top: 2px solid var(--accent);
  }
  .card-label { font-size: 13px; font-weight: 600; opacity: .8;
                margin-bottom: 8px; }
  .card-value { font-size: 26px; font-weight: 700; }
  .card-sub { font-size: 12px; opacity: .6; margin-top: 6px; }

  .goal { margin-top: 10px; height: 6px; background: rgba(128,128,128,.2);
          border-radius: 3px; overflow: hidden; }
  .goal-fill { height: 100%; border-radius: 3px; background: var(--accent); }
  .goal-text { font-size: 12px; opacity: .65; margin-top: 6px; }

  .panel {
    background: var(--bg-card); border: 1px solid var(--border);
    border-radius: 12px; padding: var(--pad);
  }

  .row { display: flex; align-items: center; gap: 10px; padding: 6px 0; }
  .icon { width: 18px; height: 18px; flex: none; }
  .icon-lang { margin-left: -6px; width: 14px; height: 14px; }
  .row-name { width: 130px; flex: none; font-size: 13px; font-weight: 500;
              white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .bar { flex: 1; height: 8px; background: rgba(128,128,128,.15);
         border-radius: 4px; overflow: hidden; }
  .bar-fill { height: 100%; border-radius: 4px; background: var(--accent);
              animation: grow .5s ease backwards; }
  @keyframes grow { from { width: 0; } }
  .row-val { flex: none; width: 90px; text-align: right; font-size: 13px; }
  .row-pct { flex: none; width: 40px; text-align: right; font-size: 12px; opacity: .6; }

  canvas { width: 100%; }
  .empty { opacity: .6; font-size: 14px; padding: 12px 0; text-align: center; }
</style>
</head>
<body>

<header>
  <h1>Code Stats</h1>
  <span class="sub">${ru ? 'локальная аналитика кодинга' : 'local-first coding analytics'}</span>
</header>

<div class="cards">
  ${statCard(ru ? 'Сегодня' : 'Today', s.todayFormatted, goalBlock)}
  ${statCard(ru ? 'Эта неделя' : 'This week', s.weekFormatted)}
  ${statCard(ru ? 'Этот месяц' : 'This month', s.monthFormatted)}
  ${statCard(ru ? 'Стрик' : 'Streak', s.streak + ' ' + (ru ? (s.streak === 1 ? 'день' : s.streak < 5 ? 'дня' : 'дней') : s.streak === 1 ? 'day' : 'days'))}
</div>

<h2>${ru ? 'Рекорды и средние' : 'Records & averages'}</h2>
<div class="cards">
  ${statCard(ru ? 'Всего за всё время' : 'All time', s.allTimeFormatted)}
  ${statCard(ru ? 'Среднее в день (неделя)' : 'Avg per day (week)', s.avgPerDayFormatted)}
  ${statCard(
    ru ? 'Лучший день' : 'Best day',
    s.bestDay ? s.bestDay.formatted : '—',
    s.bestDay ? `<div class="card-sub">${s.bestDay.day}</div>` : ''
  )}
  ${statCard(
    ru ? 'Пиковый час' : 'Peak hour',
    s.peakHour ? s.peakHour.hour : '—',
    s.peakHour ? `<div class="card-sub">${s.peakHour.formatted} ${ru ? 'в сумме' : 'total'}</div>` : ''
  )}
  ${statCard(
    ru ? 'Рекордный стрик' : 'Longest streak',
    s.longestStreak + ' ' + (ru ? (s.longestStreak === 1 ? 'день' : s.longestStreak < 5 ? 'дня' : 'дней') : s.longestStreak === 1 ? 'day' : 'days'),
    s.firstDay ? `<div class="card-sub">${ru ? 'данные с' : 'tracking since'} ${s.firstDay}</div>` : ''
  )}
  ${statCard(ru ? 'Активных дней' : 'Active days', String(s.totalDays))}
</div>

<h2>${ru ? 'Языки · эта неделя' : 'Languages · this week'}</h2>
<div class="panel">${langs.length ? langRows : emptyLang}</div>

<h2>${ru ? 'Проекты · эта неделя' : 'Projects · this week'}</h2>
<div class="panel">${s.projectsWeek.length ? projectRows : emptyLang}</div>

<h2>${ru ? 'Последние 14 дней' : 'Last 14 days'}</h2>
<div class="panel"><canvas id="daily" height="190"></canvas></div>

<h2>${ru ? 'Активность по часам · эта неделя' : 'Activity by hour · this week'}</h2>
<div class="panel"><canvas id="hours" height="160"></canvas></div>

<script>
const DATA = ${JSON.stringify(data)};
const ACCENT = '${ACCENT}';
const FG = getComputedStyle(document.body).color;

function fmtShort(sec) {
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60);
  if (h > 0) return h + (DATA.ru ? 'ч' : 'h');
  if (m > 0) return m + (DATA.ru ? 'м' : 'm');
  return Math.round(sec) + (DATA.ru ? 'с' : 's');
}

function setupCanvas(id) {
  const c = document.getElementById(id);
  const dpr = window.devicePixelRatio || 1;
  const w = c.clientWidth || c.parentElement.clientWidth || 600;
  const h = +c.getAttribute('height');
  c.width = w * dpr; c.height = h * dpr;
  c.style.height = h + 'px';
  const ctx = c.getContext('2d');
  ctx.scale(dpr, dpr);
  return [ctx, w, h];
}

// Horizontal grid + Y axis labels. Returns plot area.
function drawGrid(ctx, w, h, max, padL, padB, padT) {
  const plotH = h - padB - padT, plotW = w - padL - 6;
  const steps = 4;
  ctx.font = '11px sans-serif';
  for (let i = 0; i <= steps; i++) {
    const y = padT + plotH - (plotH * i) / steps;
    ctx.strokeStyle = 'rgba(128,128,128,.18)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padL, y);
    ctx.lineTo(w - 6, y);
    ctx.stroke();
    ctx.fillStyle = FG;
    ctx.globalAlpha = .75;
    ctx.textAlign = 'right';
    ctx.fillText(i === 0 ? '0' : fmtShort((max * i) / steps), padL - 7, y + 4);
    ctx.globalAlpha = 1;
  }
  return { plotH, plotW, padT };
}

// "Nice" ceiling for the Y axis: values that split into 4 round steps
function niceMax(v) {
  if (v <= 0) return 3600;
  const steps = [60, 120, 240, 480, 960, 1920, 3840, 7680, 14400, 28800, 57600, 86400];
  for (const s of steps) if (v <= s) return s;
  return Math.ceil(v / 86400) * 86400;
}

// daily bars
(function () {
  const [ctx, w, h] = setupCanvas('daily');
  const rows = DATA.daily14;
  const padL = 44, padB = 24, padT = 8;
  const max = niceMax(Math.max(...rows.map(r => r.total)));
  const g = drawGrid(ctx, w, h, max, padL, padB, padT);
  const gap = 8, bw = (g.plotW - gap * (rows.length - 1)) / rows.length;
  rows.forEach((r, i) => {
    const bh = Math.max((r.total / max) * g.plotH, 2); // min height even at 0
    const x = padL + i * (bw + gap), y = g.padT + g.plotH - bh;
    ctx.fillStyle = r.total ? ACCENT : 'rgba(128,128,128,.28)';
    ctx.beginPath();
    ctx.roundRect(x, y, bw, bh, [3, 3, 0, 0]);
    ctx.fill();
    ctx.fillStyle = FG;
    ctx.globalAlpha = .75;
    ctx.font = '11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(r.day, x + bw / 2, h - 7);
    ctx.globalAlpha = 1;
  });
})();

// hourly bars
(function () {
  const [ctx, w, h] = setupCanvas('hours');
  const rows = Array.from({ length: 24 }, () => 0);
  DATA.hoursWeek.forEach(r => rows[r.hour] = r.total);
  const padL = 44, padB = 24, padT = 8;
  const max = niceMax(Math.max(...rows));
  const g = drawGrid(ctx, w, h, max, padL, padB, padT);
  const bw = g.plotW / 24;
  rows.forEach((t, i) => {
    const bh = Math.max((t / max) * g.plotH, 2);
    const x = padL + i * bw + 2, y = g.padT + g.plotH - bh;
    ctx.fillStyle = t ? ACCENT : 'rgba(128,128,128,.28)';
    ctx.globalAlpha = t ? 0.45 + 0.55 * (t / max) : 1;
    ctx.beginPath();
    ctx.roundRect(x, y, Math.max(bw - 4, 2), bh, [3, 3, 0, 0]);
    ctx.fill();
    ctx.globalAlpha = 1;
    if (i % 3 === 0) {
      ctx.fillStyle = FG;
      ctx.globalAlpha = .75;
      ctx.font = '11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(i + ':00', padL + i * bw + bw / 2, h - 7);
      ctx.globalAlpha = 1;
    }
  });
})();
</script>
</body>
</html>`;
}

module.exports = { openDashboard, refreshDashboard };
