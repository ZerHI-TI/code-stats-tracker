const { localDay } = require('./storage');

function dayShift(base, delta) {
  const d = new Date(base);
  d.setDate(d.getDate() + delta);
  return localDay(d);
}

function startOfWeek(date) {
  const d = new Date(date);
  const dow = (d.getDay() + 6) % 7; // Monday = 0
  d.setDate(d.getDate() - dow);
  return d;
}

function isRu() {
  try {
    const vscode = require('vscode');
    const pref = vscode.workspace.getConfiguration('codeStats').get('language');
    if (pref === 'ru') return true;
    if (pref === 'en') return false;
    return (vscode.env.language || 'en').startsWith('ru');
  } catch {
    return false;
  }
}

function ruPlural(n, one, few, many) {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}

function formatDuration(seconds) {
  seconds = Math.round(seconds);
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (isRu()) {
    if (h > 0) return m > 0 ? `${h} ${ruPlural(h, 'час', 'часа', 'часов')} ${m} мин` : `${h} ${ruPlural(h, 'час', 'часа', 'часов')}`;
    if (m > 0) return `${m} мин`;
    return `${s} сек`;
  }
  if (h > 0) return m > 0 ? `${h} hr ${m} min` : `${h} hr`;
  if (m > 0) return `${m} min`;
  return `${s} sec`;
}

// Compact form for chart axis labels
function formatShort(seconds) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (h > 0) return isRu() ? `${h}ч` : `${h}h`;
  if (m > 0) return isRu() ? `${m}м` : `${m}m`;
  return `${Math.round(seconds)}s`;
}

// Current streak: consecutive days with activity ending today (or yesterday).
function currentStreak(activeDays) {
  const set = new Set(activeDays);
  const today = localDay(new Date());
  let cursor = set.has(today) ? today : dayShift(new Date(), -1);
  if (!set.has(cursor)) return 0;
  let streak = 0;
  while (set.has(cursor)) {
    streak++;
    cursor = dayShift(new Date(cursor + 'T12:00:00'), -1);
  }
  return streak;
}

// Longest run of consecutive active days ever
function longestStreak(activeDays) {
  let best = 0, run = 0, prev = null;
  for (const day of activeDays) {
    run = prev && dayShift(new Date(prev + 'T12:00:00'), 1) === day ? run + 1 : 1;
    if (run > best) best = run;
    prev = day;
  }
  return best;
}

function formatHour(h) {
  return `${String(h).padStart(2, '0')}:00`;
}

function buildSummary(storage) {
  const today = localDay(new Date());
  const weekStart = localDay(startOfWeek(new Date()));
  const monthStart = today.slice(0, 8) + '01';

  const todayTotal = storage.totalForDay(today);
  const weekTotal = storage.totalBetween(weekStart, today);
  const monthTotal = storage.totalBetween(monthStart, today);
  const goalHours = vscodeGoal();

  const activeDays = storage.activeDays();
  const activeWeekDays = storage.dailyTotals(weekStart, today);
  const best = storage.bestDay();
  const hoursAll = storage.byHour('0000-01-01', '9999-12-31');
  const peak = hoursAll.reduce((a, b) => (b.total > ((a && a.total) || 0) ? b : a), null);
  const allTime = storage.totalAllTime();

  return {
    today: todayTotal,
    week: weekTotal,
    month: monthTotal,
    todayFormatted: formatDuration(todayTotal),
    weekFormatted: formatDuration(weekTotal),
    monthFormatted: formatDuration(monthTotal),
    streak: currentStreak(activeDays),
    longestStreak: longestStreak(activeDays),
    goalHours,
    goalProgress: goalHours > 0 ? Math.min(1, todayTotal / (goalHours * 3600)) : null,
    allTimeFormatted: formatDuration(allTime),
    totalDays: activeDays.length,
    firstDay: storage.firstDay(),
    avgPerDayFormatted: formatDuration(
      activeWeekDays.length ? weekTotal / activeWeekDays.length : 0
    ),
    bestDay: best ? { day: best.day, formatted: formatDuration(best.total) } : null,
    peakHour: peak ? { hour: `${String(peak.hour).padStart(2, '0')}:00`, formatted: formatDuration(peak.total) } : null,
    languagesToday: storage.byLanguage(today, today),
    languagesWeek: storage.byLanguage(weekStart, today),
    projectsWeek: storage.byProject(weekStart, today),
    projectLangs: storage.projectTopLanguages(weekStart, today),
    daily14: lastNDays(storage, 14),
    hoursWeek: storage.byHour(weekStart, today),
  };
}

function lastNDays(storage, n) {
  const today = localDay(new Date());
  const from = dayShift(new Date(), -(n - 1));
  const rows = storage.dailyTotals(from, today);
  const map = new Map(rows.map((r) => [r.day, r.total]));
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    const day = dayShift(new Date(), -i);
    out.push({ day, total: map.get(day) || 0 });
  }
  return out;
}

function vscodeGoal() {
  const vscode = require('vscode');
  return vscode.workspace.getConfiguration('codeStats').get('dailyGoalHours') || 0;
}

function weeklySummaryText(storage) {
  const today = localDay(new Date());
  const weekStart = localDay(startOfWeek(new Date()));
  const langs = storage.byLanguage(weekStart, today);
  const projects = storage.byProject(weekStart, today);
  const total = storage.totalBetween(weekStart, today);
  const ru = isRu();

  const top = (rows) =>
    rows
      .slice(0, 5)
      .map((r) => `  • ${r.language || r.project}: ${formatDuration(r.total)}`)
      .join('\n') || (ru ? '  (нет данных)' : '  (no data)');

  return ru
    ? `Неделя ${weekStart} → ${today}\n` +
        `Всего за кодом: ${formatDuration(total)}\n\n` +
        `Топ языков:\n${top(langs)}\n\n` +
        `Топ проектов:\n${top(projects)}`
    : `Week ${weekStart} → ${today}\n` +
        `Total coding time: ${formatDuration(total)}\n\n` +
        `Top languages:\n${top(langs)}\n\n` +
        `Top projects:\n${top(projects)}`;
}

module.exports = { buildSummary, formatDuration, formatShort, weeklySummaryText, dayShift, startOfWeek, isRu };
