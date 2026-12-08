const path = require('path');
const { DatabaseSync } = require('node:sqlite');

// Time is stored in "durations": one row per activity heartbeat.
// duration is in seconds; heartbeats arrive every HEARTBEAT_SECONDS
// while the user is active, so summing durations gives coding time.
class Storage {
  constructor(storageDir) {
    this.db = new DatabaseSync(path.join(storageDir, 'code-stats.db'));
    this.db.exec('PRAGMA journal_mode = WAL');
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS durations (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        ts INTEGER NOT NULL,          -- unix seconds
        day TEXT NOT NULL,            -- YYYY-MM-DD (local)
        language TEXT NOT NULL,
        project TEXT NOT NULL,
        duration INTEGER NOT NULL     -- seconds
      );
      CREATE INDEX IF NOT EXISTS idx_durations_day ON durations(day);
      CREATE INDEX IF NOT EXISTS idx_durations_ts ON durations(ts);
    `);
    this.insertStmt = this.db.prepare(
      'INSERT INTO durations (ts, day, language, project, duration) VALUES (?, ?, ?, ?, ?)'
    );
  }

  insert(durationSec, language, project) {
    const now = new Date();
    this.insertStmt.run(
      Math.floor(now.getTime() / 1000),
      localDay(now),
      language || 'unknown',
      project || 'unknown',
      durationSec
    );
  }

  // Sum of durations for a single day (YYYY-MM-DD)
  totalForDay(day) {
    const row = this.db
      .prepare('SELECT COALESCE(SUM(duration),0) AS s FROM durations WHERE day = ?')
      .get(day);
    return row.s;
  }

  // Sum between two inclusive day strings
  totalBetween(fromDay, toDay) {
    const row = this.db
      .prepare('SELECT COALESCE(SUM(duration),0) AS s FROM durations WHERE day BETWEEN ? AND ?')
      .get(fromDay, toDay);
    return row.s;
  }

  byLanguage(fromDay, toDay) {
    return this.db
      .prepare(
        `SELECT language, SUM(duration) AS total FROM durations
         WHERE day BETWEEN ? AND ? GROUP BY language ORDER BY total DESC`
      )
      .all(fromDay, toDay);
  }

  byProject(fromDay, toDay) {
    return this.db
      .prepare(
        `SELECT project, SUM(duration) AS total FROM durations
         WHERE day BETWEEN ? AND ? GROUP BY project ORDER BY total DESC`
      )
      .all(fromDay, toDay);
  }

  dailyTotals(fromDay, toDay) {
    return this.db
      .prepare(
        `SELECT day, SUM(duration) AS total FROM durations
         WHERE day BETWEEN ? AND ? GROUP BY day ORDER BY day`
      )
      .all(fromDay, toDay);
  }

  // Hour-of-day histogram (0-23) for a range — for the activity chart
  byHour(fromDay, toDay) {
    return this.db
      .prepare(
        `SELECT CAST(strftime('%H', ts, 'unixepoch', 'localtime') AS INTEGER) AS hour,
                SUM(duration) AS total
         FROM durations WHERE day BETWEEN ? AND ?
         GROUP BY hour ORDER BY hour`
      )
      .all(fromDay, toDay);
  }

  // All days with activity, for streak calculation
  activeDays() {
    return this.db
      .prepare('SELECT DISTINCT day FROM durations ORDER BY day')
      .all()
      .map((r) => r.day);
  }

  firstDay() {
    const row = this.db.prepare('SELECT MIN(day) AS d FROM durations').get();
    return row.d;
  }

  exportRows(fromDay, toDay) {
    return this.db
      .prepare(
        `SELECT ts, day, language, project, duration FROM durations
         WHERE day BETWEEN ? AND ? ORDER BY ts`
      )
      .all(fromDay, toDay);
  }

  // Languages that aren't real coding — cleaned up by the cleanup command
  static NOISE_LANGUAGES = ['unknown', 'plaintext', 'ignore', 'log', 'scminput', 'output'];

  deleteNoise() {
    const placeholders = Storage.NOISE_LANGUAGES.map(() => '?').join(',');
    const res = this.db
      .prepare(`DELETE FROM durations WHERE language IN (${placeholders})`)
      .run(...Storage.NOISE_LANGUAGES);
    return res.changes;
  }

  resetAll() {
    const res = this.db.prepare('DELETE FROM durations').run();
    return res.changes;
  }

  bestDay() {
    return this.db
      .prepare(
        `SELECT day, SUM(duration) AS total FROM durations
         GROUP BY day ORDER BY total DESC LIMIT 1`
      )
      .get();
  }

  totalAllTime() {
    return this.db.prepare('SELECT COALESCE(SUM(duration),0) AS s FROM durations').get().s;
  }

  // Dominant language per project: { project: languageId }
  projectTopLanguages(fromDay, toDay) {
    const rows = this.db
      .prepare(
        `SELECT project, language, SUM(duration) AS total FROM durations
         WHERE day BETWEEN ? AND ? GROUP BY project, language ORDER BY total DESC`
      )
      .all(fromDay, toDay);
    const top = {};
    for (const r of rows) {
      if (!(r.project in top)) top[r.project] = r.language;
    }
    return top;
  }

  close() {
    this.db.close();
  }
}

function localDay(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

module.exports = { Storage, localDay };
