const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vscode = require('vscode');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function run() {
  const ext = vscode.extensions.getExtension('ZerHI-TI.code-stats-tracker');
  assert.ok(ext, 'extension not found');
  await ext.activate();
  assert.ok(ext.isActive, 'extension failed to activate');
  await sleep(1000); // let onStartupFinished handlers settle

  // Open a real document and type into it to trigger heartbeats
  const doc = await vscode.workspace.openTextDocument({
    language: 'haskell',
    content: '-- test\n',
  });
  await vscode.window.showTextDocument(doc);

  const edit = async (text) => {
    await vscode.window.activeTextEditor.edit((b) =>
      b.insert(new vscode.Position(1, 0), text)
    );
  };

  await edit('main = putStrLn "hi"\n');
  await sleep(2000); // first flush sets lastHeartbeat
  await edit('-- more typing\n');
  await sleep(2000); // second flush should insert a row
  await edit('-- even more typing\n');
  await sleep(2000);

  // DB lives in <user-data-dir>/User/globalStorage/<ext-id>/code-stats.db
  const dbPath = path.join(
    process.env.CODE_STATS_TEST_USERDATA,
    'User',
    'globalStorage',
    'ZerHI-TI.code-stats-tracker',
    'code-stats.db'
  );
  assert.ok(fs.existsSync(dbPath), 'code-stats.db not found at ' + dbPath);

  const { DatabaseSync } = require('node:sqlite');
  const db = new DatabaseSync(dbPath);
  const rows = db.prepare('SELECT COUNT(*) AS c FROM durations').get();
  console.log('duration rows in db:', rows.c);
  assert.ok(rows.c > 0, 'no heartbeat rows were written');
  const langs = db
    .prepare('SELECT DISTINCT language FROM durations')
    .all()
    .map((r) => r.language);
  console.log('languages recorded:', langs.join(','));
  db.close();

  // Commands must be registered
  const cmds = await vscode.commands.getCommands(true);
  for (const c of [
    'codeStats.openDashboard',
    'codeStats.showWeeklySummary',
    'codeStats.setDailyGoal',
    'codeStats.exportData',
    'codeStats.cleanupUnknown',
    'codeStats.resetAll',
    'codeStats.menu',
  ]) {
    assert.ok(cmds.includes(c), `command missing: ${c}`);
  }

  // Dashboard opens without throwing
  await vscode.commands.executeCommand('codeStats.openDashboard');
  await sleep(500);
  console.log('ALL_ASSERTIONS_PASSED');
}

module.exports = { run };
