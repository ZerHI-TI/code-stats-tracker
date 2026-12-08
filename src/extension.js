const vscode = require('vscode');
const fs = require('fs');
const path = require('path');
const { Storage, localDay } = require('./storage');
const { Tracker } = require('./tracker');
const { buildSummary, formatDuration, weeklySummaryText, isRu } = require('./stats');
const { openDashboard, refreshDashboard } = require('./dashboard');

let storage, tracker, statusBar;

function activate(context) {
  const storageDir = context.globalStorageUri.fsPath;
  fs.mkdirSync(storageDir, { recursive: true });

  // Migrate data from the pre-publish extension id (local-dev.code-stats-tracker)
  const newDb = path.join(storageDir, 'code-stats.db');
  const oldDir = path.join(path.dirname(storageDir), 'local-dev.code-stats-tracker');
  if (!fs.existsSync(newDb) && fs.existsSync(path.join(oldDir, 'code-stats.db'))) {
    for (const f of ['code-stats.db', 'code-stats.db-wal', 'code-stats.db-shm']) {
      const src = path.join(oldDir, f);
      if (fs.existsSync(src)) fs.copyFileSync(src, path.join(storageDir, f));
    }
  }

  storage = new Storage(storageDir);

  statusBar = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 50);
  statusBar.command = 'codeStats.menu';
  statusBar.tooltip = 'Code Stats';
  statusBar.show();
  context.subscriptions.push(statusBar);

  let lastDashRefresh = 0;
  tracker = new Tracker(storage, () => {
    updateStatusBar();
    const now = Date.now();
    if (now - lastDashRefresh > 30000) {
      lastDashRefresh = now;
      refreshDashboard(storage, context.extensionUri);
    }
  });
  tracker.start();
  context.subscriptions.push({ dispose: () => tracker.dispose() });

  updateStatusBar();

  context.subscriptions.push(
    vscode.commands.registerCommand('codeStats.menu', showMenu),
    vscode.commands.registerCommand('codeStats.openDashboard', () =>
      openDashboard(storage, context.extensionUri)
    ),
    vscode.commands.registerCommand('codeStats.showWeeklySummary', () => {
      vscode.window.showInformationMessage(weeklySummaryText(storage), { modal: true });
    }),
    vscode.commands.registerCommand('codeStats.setDailyGoal', async () => {
      const cur = vscode.workspace.getConfiguration('codeStats').get('dailyGoalHours');
      const v = await vscode.window.showInputBox({
        prompt: isRu() ? 'Дневная цель в часах (0 = выкл)' : 'Daily coding goal in hours (0 = off)',
        value: String(cur || ''),
        validateInput: (x) => (isNaN(parseFloat(x)) ? (isRu() ? 'Введите число' : 'Enter a number') : null),
      });
      if (v !== undefined) {
        await vscode.workspace
          .getConfiguration('codeStats')
          .update('dailyGoalHours', parseFloat(v), vscode.ConfigurationTarget.Global);
        updateStatusBar();
        refreshDashboard(storage, context.extensionUri);
      }
    }),
    vscode.commands.registerCommand('codeStats.exportData', exportData),
    vscode.commands.registerCommand('codeStats.cleanupUnknown', () => {
      const n = storage.deleteNoise();
      updateStatusBar();
      refreshDashboard(storage, context.extensionUri);
      vscode.window.showInformationMessage(
        isRu()
          ? `Code Stats: удалено ${n} записей с «шумовыми» языками (unknown, plaintext, ignore…)`
          : `Code Stats: removed ${n} noise entries (unknown, plaintext, ignore…)`
      );
    }),
    vscode.commands.registerCommand('codeStats.resetAll', async () => {
      const warn = isRu()
        ? 'Удалить ВСЮ статистику Code Stats? Это необратимо.'
        : 'Delete ALL Code Stats data? This cannot be undone.';
      const yes = isRu() ? 'Удалить всё' : 'Delete everything';
      const pick = await vscode.window.showWarningMessage(warn, { modal: true }, yes);
      if (pick !== yes) return;
      const n = storage.resetAll();
      updateStatusBar();
      refreshDashboard(storage, context.extensionUri);
      vscode.window.showInformationMessage(
        isRu() ? `Code Stats: удалено ${n} записей` : `Code Stats: deleted ${n} entries`
      );
    }),
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration('codeStats')) {
        updateStatusBar();
        refreshDashboard(storage, context.extensionUri);
      }
    })
  );
}

async function showMenu() {
  const ru = isRu();
  const pick = await vscode.window.showQuickPick(
    [
      { label: `$(graph) ${ru ? 'Дашборд' : 'Dashboard'}`, description: ru ? 'графики и статистика' : 'charts and stats', cmd: 'codeStats.openDashboard' },
      { label: `$(calendar) ${ru ? 'Сводка за неделю' : 'Weekly summary'}`, description: ru ? 'топ языков и проектов' : 'top languages & projects', cmd: 'codeStats.showWeeklySummary' },
      { label: `$(target) ${ru ? 'Дневная цель' : 'Set daily goal'}`, description: ru ? 'часов кодинга в день' : 'coding hours per day', cmd: 'codeStats.setDailyGoal' },
      { label: `$(export) ${ru ? 'Экспорт данных' : 'Export data'}`, description: 'CSV / JSON', cmd: 'codeStats.exportData' },
      { label: `$(clear-all) ${ru ? 'Убрать шумовые записи' : 'Remove noise entries'}`, description: 'unknown, plaintext, ignore…', cmd: 'codeStats.cleanupUnknown' },
      { label: `$(trash) ${ru ? 'Сбросить всю статистику' : 'Reset all data'}`, description: ru ? 'необратимо' : 'irreversible', cmd: 'codeStats.resetAll' },
      { label: `$(globe) ${ru ? 'Язык интерфейса' : 'UI language'}`, description: vscode.workspace.getConfiguration('codeStats').get('language') || 'auto', cmd: '_lang' },
      { label: `$(gear) ${ru ? 'Настройки' : 'Settings'}`, description: ru ? 'таймаут простоя, формат статусбара' : 'idle timeout, status bar format', cmd: '_workbench' },
    ],
    { placeHolder: 'Code Stats' }
  );
  if (!pick) return;
  if (pick.cmd === '_workbench') {
    vscode.commands.executeCommand('workbench.action.openSettings', 'codeStats');
  } else if (pick.cmd === '_lang') {
    const cur = vscode.workspace.getConfiguration('codeStats').get('language') || 'auto';
    const v = await vscode.window.showQuickPick(
      [
        { label: 'auto', description: ru ? 'как в VS Code' : 'follow VS Code' },
        { label: 'en', description: 'English' },
        { label: 'ru', description: 'Русский' },
      ],
      { placeHolder: `Language (${cur})` }
    );
    if (v) {
      await vscode.workspace
        .getConfiguration('codeStats')
        .update('language', v.label, vscode.ConfigurationTarget.Global);
    }
  } else {
    vscode.commands.executeCommand(pick.cmd);
  }
}

function updateStatusBar() {
  const s = buildSummary(storage);
  const cfg = vscode.workspace.getConfiguration('codeStats');
  const format = cfg.get('statusBarFormat') || '{today} today';
  const topLang = s.languagesToday[0] ? s.languagesToday[0].language : '—';
  const ru = isRu();

  statusBar.text =
    '$(clock) ' +
    format
      .replace('{today}', s.todayFormatted)
      .replace('{week}', s.weekFormatted)
      .replace('{lang}', topLang);

  let tooltip = ru
    ? `Сегодня: ${s.todayFormatted}\nНеделя: ${s.weekFormatted}\nСтрик: ${s.streak} дн.`
    : `Today: ${s.todayFormatted}\nWeek: ${s.weekFormatted}\nStreak: ${s.streak}d`;
  if (s.goalProgress !== null) {
    tooltip += ru
      ? `\nДневная цель: ${Math.round(s.goalProgress * 100)}% от ${s.goalHours} ч`
      : `\nDaily goal: ${Math.round(s.goalProgress * 100)}% of ${s.goalHours}h`;
  }
  statusBar.tooltip = tooltip + (ru ? '\nКлик — открыть меню' : '\nClick to open menu');
}

async function exportData() {
  const fmt = await vscode.window.showQuickPick(['CSV', 'JSON'], {
    placeHolder: isRu() ? 'Формат экспорта' : 'Export format',
  });
  if (!fmt) return;

  const uri = await vscode.window.showSaveDialog({
    defaultUri: vscode.Uri.file(`code-stats-export.${fmt.toLowerCase()}`),
    filters: { [fmt]: [fmt.toLowerCase()] },
  });
  if (!uri) return;

  const rows = storage.exportRows('0000-01-01', '9999-12-31');
  let content;
  if (fmt === 'CSV') {
    content =
      'timestamp,day,language,project,duration_seconds\n' +
      rows
        .map(
          (r) =>
            `${r.ts},${r.day},"${r.language}","${r.project.replace(/"/g, '""')}",${r.duration}`
        )
        .join('\n');
  } else {
    content = JSON.stringify(rows, null, 2);
  }
  fs.writeFileSync(uri.fsPath, content, 'utf8');
  vscode.window.showInformationMessage(
    isRu()
      ? `Code Stats: экспортировано ${rows.length} записей в ${uri.fsPath}`
      : `Code Stats: exported ${rows.length} rows to ${uri.fsPath}`
  );
}

function deactivate() {
  if (tracker) tracker.dispose();
  if (storage) storage.close();
}

module.exports = { activate, deactivate };
