const vscode = require('vscode');
const { localDay } = require('./storage');

// Heartbeat-based tracker, WakaTime style: activity events push the
// "last activity" timestamp forward; a periodic timer writes a heartbeat
// row while the user is active and within the idle timeout.
const HEARTBEAT_SECONDS = 120;

class Tracker {
  constructor(storage, onTick) {
    this.storage = storage;
    this.onTick = onTick; // called after each flush so UI can refresh
    this.lastActivity = Date.now();
    this.lastHeartbeat = 0;
    this.disposables = [];
  }

  start() {
    const bump = () => this.ping();
    this.disposables.push(
      vscode.workspace.onDidChangeTextDocument((e) => {
        if (e.contentChanges.length > 0) bump();
      }),
      vscode.window.onDidChangeActiveTextEditor(bump),
      vscode.window.onDidChangeTextEditorSelection((e) => {
        if (!e.selections.some((s) => s.isEmpty === false)) bump();
      }),
      vscode.workspace.onDidSaveTextDocument(bump),
      vscode.window.onDidChangeActiveTerminal(bump),
      vscode.window.onDidChangeWindowState((s) => {
        if (s.focused) bump();
      })
    );

    this.timer = setInterval(() => this.flush(), 30 * 1000);
  }

  ping() {
    this.lastActivity = Date.now();
    this.flush();
  }

  isIdle() {
    const cfg = vscode.workspace.getConfiguration('codeStats');
    const idleMs = (cfg.get('idleTimeoutMinutes') || 10) * 60 * 1000;
    return Date.now() - this.lastActivity > idleMs;
  }

  flush() {
    if (this.isIdle()) {
      this.lastHeartbeat = 0; // reset so idle time is never counted
      return;
    }
    const now = Date.now();
    if (!this.lastHeartbeat) {
      this.lastHeartbeat = now;
      return;
    }
    const sinceLast = Math.min(now - this.lastHeartbeat, HEARTBEAT_SECONDS * 2000);
    if (sinceLast < 1000) return;

    this.storage.insert(
      Math.round(sinceLast / 1000),
      this.currentLanguage(),
      this.currentProject()
    );
    if (this.onTick) this.onTick();
    this.lastHeartbeat = now;
  }

  currentLanguage() {
    const editor = vscode.window.activeTextEditor;
    if (editor && editor.document.languageId !== 'plaintext') {
      this.lastLanguage = editor.document.languageId;
    } else if (editor) {
      this.lastLanguage = 'plaintext';
    }
    return this.lastLanguage || 'unknown';
  }

  currentProject() {
    const folders = vscode.workspace.workspaceFolders;
    if (folders && folders.length > 0) {
      this.lastProject = folders[0].name;
      return this.lastProject;
    }
    const editor = vscode.window.activeTextEditor;
    if (editor && editor.document.uri.scheme === 'file') {
      this.lastProject = require('path').basename(
        require('path').dirname(editor.document.uri.fsPath)
      );
    }
    return this.lastProject || 'no-project';
  }

  todayString() {
    return localDay(new Date());
  }

  dispose() {
    clearInterval(this.timer);
    this.disposables.forEach((d) => d.dispose());
  }
}

module.exports = { Tracker, HEARTBEAT_SECONDS };
