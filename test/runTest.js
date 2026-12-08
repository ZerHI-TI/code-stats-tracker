const path = require('path');
const os = require('os');
const fs = require('fs');
const { runTests } = require('@vscode/test-electron');

async function main() {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cst-vscode-'));
  // inherited by the extension host process
  process.env.CODE_STATS_TEST_USERDATA = userDataDir;
  try {
    await runTests({
      extensionDevelopmentPath: path.resolve(__dirname, '..'),
      extensionTestsPath: path.resolve(__dirname, 'suite', 'index.js'),
      launchArgs: ['--user-data-dir', userDataDir, '--disable-gpu'],
    });
    console.log('E2E_PASSED');
    process.exit(0);
  } catch (e) {
    console.error('E2E_FAILED', e);
    process.exit(1);
  }
}
main();
