const Module = require('module');
const orig = Module._load;
const mockVscode = {
  ViewColumn: { One: 1 },
  env: { language: 'ru' },
  workspace: { getConfiguration: () => ({ get: (k) => (k === 'dailyGoalHours' ? 4 : undefined) }) },
  window: {},
  Uri: { joinPath: (base, ...parts) => ({ fsPath: [base.fsPath, ...parts].join('/') }) },
};
Module._load = function (req, ...a) {
  if (req === 'vscode') return mockVscode;
  return orig.apply(this, [req, ...a]);
};
const fs = require('fs');
const os = require('os');
const path = require('path');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'dashtest-'));
const { Storage, localDay } = require('../src/storage');
const s = new Storage(tmp);
const ins = s.db.prepare('INSERT INTO durations (ts,day,language,project,duration) VALUES (?,?,?,?,?)');
const langs = [['haskell', 4200], ['typescript', 3100], ['python', 2400], ['rust', 1500], ['javascript', 900], ['go', 600], ['markdown', 300]];
const now = Math.floor(Date.now() / 1000);
for (let d = 0; d < 14; d++) {
  const day = new Date();
  day.setDate(day.getDate() - d);
  langs.forEach(([l, base], i) => {
    if ((d + i) % 3 !== 0)
      ins.run(now - d * 86400, localDay(day), l, d % 2 ? 'my-haskell-app' : 'web-frontend', Math.round((base * (0.4 + (d % 5) / 8)) / 8));
  });
}
let html = '';
mockVscode.window.createWebviewPanel = () => ({
  webview: {
    cspSource: '*',
    asWebviewUri: (u) => 'media/icons/' + u.fsPath.split('/').pop(),
    set html(v) { html = v; },
  },
  onDidDispose: () => {},
  reveal() {},
});
const { openDashboard } = require('../src/dashboard');
openDashboard(s, { fsPath: path.resolve(__dirname, '..').replace(/\\/g, '/') });
fs.writeFileSync(path.join(__dirname, '..', 'preview.html'), html);
console.log('html bytes:', html.length, '| icon refs:', (html.match(/media\/icons\//g) || []).length);
s.close();
