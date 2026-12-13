import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const scriptUrl = new URL('../scripts/fetch-oer.mjs', import.meta.url).href;

test('preserves cached OER snapshots when MPOB requests fail', async (t) => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'fetch-oer-test-'));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));

  const marketDirectory = path.join(directory, 'market');
  await fs.mkdir(marketDirectory);
  const history = JSON.stringify({
    from: '2026-11',
    to: '2026-11',
    months: [{ period: '2026-11' }],
  });
  const latest = JSON.stringify({ period: '2026-11' });
  await fs.writeFile(path.join(marketDirectory, 'oer-history.json'), history);
  await fs.writeFile(path.join(marketDirectory, 'oer-latest.json'), latest);

  const run = spawnSync(process.execPath, ['--input-type=module', '-e', `
    globalThis.fetch = async () => { throw new TypeError('fetch failed'); };
    globalThis.setTimeout = (callback) => { callback(); return 0; };
    await import(${JSON.stringify(scriptUrl)});
  `], { cwd: directory, encoding: 'utf8' });

  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stderr, /retaining the last good snapshot through 2026-11/);
  assert.equal(await fs.readFile(path.join(marketDirectory, 'oer-history.json'), 'utf8'), history);
  assert.equal(await fs.readFile(path.join(marketDirectory, 'oer-latest.json'), 'utf8'), latest);
});
