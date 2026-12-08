// E2E regression test for:
// 1. Global Omnibox Quick-Switcher dropdown (works while viewing detail, cross-category, URL paste, recent repos)
// 2. Detail Prev / Next navigation
// 3. 720-920px 2-pane responsive layout + sidebar drawer
// 4. Esc cascade (dropdown -> input blur/clear -> narrow detail collapse -> bar mode -> hide)
//
// Uses Node reference server by default, or REPO_SHELF_SERVER_BIN for the .NET desktop service.
// Run with: node tests/e2e/search-and-esc.mjs

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..', '..');
const TOKEN = 'search-esc-e2e-token';

const log = (...a) => console.log('[search-and-esc]', ...a);
let failures = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures += 1;
}

function freePort() {
  return new Promise((resolve) => {
    const s = http.createServer();
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });
}

async function waitForHealth(port) {
  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline) {
    try {
      if ((await fetch(`http://127.0.0.1:${port}/api/health`)).ok) return;
    } catch { /* retry */ }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('server did not become healthy');
}

function startServer(port, dataDir) {
  const bin = process.env.REPO_SHELF_SERVER_BIN;
  const command = bin || process.execPath;
  const args = bin ? ['--service'] : [path.join(rootDir, 'server', 'index.js')];
  const child = spawn(command, args, {
    env: {
      ...process.env,
      REPO_SHELF_PORT: String(port),
      REPO_SHELF_DATA_DIR: dataDir,
      REPO_SHELF_TOKEN: TOKEN,
      REPO_SHELF_GITHUB_API: 'http://127.0.0.1:9',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.stderr.on('data', (d) => process.stderr.write(`[server] ${d}`));
  return child;
}

async function stopServer(child) {
  if (!child || child.exitCode !== null) return;
  child.kill();
  await new Promise((resolve) => {
    child.once('exit', resolve);
    setTimeout(resolve, 3000);
  });
}

async function main() {
  const port = await freePort();
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'repo-shelf-search-esc-'));
  const server = startServer(port, dataDir);
  let browser;

  try {
    await waitForHealth(port);
    const base = `http://127.0.0.1:${port}`;
    const headers = { 'x-reposhelf-token': TOKEN, 'content-type': 'application/json' };
    const now = new Date().toISOString();

    const seed = [
      { id: 2001, name: 'react-motion-kit', tag: 'frontend', stars: 500, desc: 'React spring motion library' },
      { id: 2002, name: 'three-scenes', tag: 'frontend', stars: 400, desc: '3D scene helpers for WebGL' },
      { id: 2003, name: 'css-glow', tag: 'frontend', stars: 300, desc: 'CSS glow effects' },
      { id: 2004, name: 'agent-runner', tag: 'ai-tools', stars: 600, desc: 'Autonomous agent task runner' },
      { id: 2005, name: 'prompt-eval', tag: 'ai-tools', stars: 250, desc: 'Prompt evaluation harness' },
      { id: 2006, name: 'vector-store', tag: 'ai-tools', stars: 350, desc: 'Local vector index' },
    ];

    const repos = seed.map((r, i) => ({
      githubId: r.id,
      owner: 'o',
      name: r.name,
      fullName: `o/${r.name}`,
      htmlUrl: `https://github.com/o/${r.name}`,
      description: r.desc,
      topics: [r.tag],
      language: 'TypeScript',
      licenseId: 'MIT',
      archived: false,
      pushedAt: now,
      stars: r.stars,
      defaultBranch: 'main',
      readme: `# ${r.name}\n\n${r.desc}`,
      readmeTruncated: false,
      fetchedAt: now,
      refreshStatus: 'ok',
      starredUpstream: false,
      seenInImport: false,
      createdAt: new Date(Date.now() - i * 60_000).toISOString(),
      annotation: { reason: '', notes: '', tags: [r.tag], projects: [], status: 'inbox' },
    }));

    const r = await fetch(`${base}/api/restore?mode=merge`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ app: 'repo-shelf', version: 1, repos }),
    });
    check('seed 6 repos across 2 categories', r.ok, String(r.status));

    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({ viewport: { width: 680, height: 600 }, locale: 'zh-CN' });
    const page = await context.newPage();
    page.on('pageerror', (e) => check('no page errors', false, e.message));

    await page.addInitScript(() => {
      window.__hostMsgs = [];
      window.chrome = {
        webview: {
          postMessage: (m) => { window.__hostMsgs.push(m); },
          addEventListener: () => {},
        },
      };
    });

    await page.goto(base);
    await page.evaluate(() => {
      localStorage.setItem('repo-shelf-lang', 'zh-CN');
      localStorage.removeItem('repo-shelf-recent');
    });
    await page.reload();
    await page.waitForSelector('.result-item');

    // 1. Narrow (680x600) detail view: open repo A, search repo B via dropdown, Enter switches directly
    await page.locator('.result-item', { hasText: 'react-motion-kit' }).click();
    await page.waitForSelector('#detail-content .detail-title');
    const resultsHiddenInNarrowDetail = await page.evaluate(() => {
      const rp = document.getElementById('results-pane');
      return getComputedStyle(rp).display === 'none';
    });
    check('narrow detail hides results-pane', resultsHiddenInNarrowDetail);

    await page.fill('#omnibox', 'agent-runner');
    await page.waitForSelector('#omni-dropdown:not(.hidden) .omni-item:has-text("agent-runner")');
    const ddText = await page.locator('#omni-dropdown').textContent();
    check('dropdown shows matching repo while in narrow detail view', ddText?.includes('agent-runner') ?? false);
    await page.press('#omnibox', 'Enter');
    await page.waitForFunction(() => document.querySelector('#detail-content .detail-title')?.textContent?.includes('o/agent-runner'));
    check('Enter in dropdown switches detail directly to agent-runner', true);

    // 2. Narrow detail URL paste shows URL action card in dropdown
    await page.fill('#omnibox', 'https://github.com/o/new-repo');
    await page.waitForSelector('#omni-dropdown:not(.hidden) .omni-dd-url');
    const urlText = await page.locator('#omni-dropdown .omni-dd-url').textContent();
    check('dropdown shows URL action card in detail view', urlText?.includes('o/new-repo') ?? false);

    // 3. Cross-category dropdown search & scope toggle
    await page.click('#btn-omni-clear');
    await page.keyboard.press('Escape');
    await page.click('.detail-back');
    await page.click('#btn-sidebar-toggle');
    await page.waitForSelector('#app.sidebar-drawer-open');
    await page.click('#category-list .cat-chip:has-text("frontend")');
    await page.waitForFunction(() => document.querySelectorAll('#results-list .result-item').length === 3);

    await page.fill('#omnibox', 'agent-runner');
    await page.waitForSelector('#omni-dropdown:not(.hidden) .omni-item');
    check('cross-category dropdown finds agent-runner under default all scope',
      (await page.locator('#omni-dropdown .omni-item').textContent())?.includes('agent-runner') ?? false);

    await page.click('#omni-dropdown .omni-scope-btn:has-text("frontend")');
    await page.waitForSelector('#omni-dropdown .omni-dd-empty');
    check('scope toggle to current category hides cross-category result', true);

    await page.click('#omni-dropdown .omni-dd-empty .btn-primary');
    await page.waitForSelector('#omni-dropdown .omni-item');
    await page.locator('#omni-dropdown .omni-item').first().click();
    await page.waitForFunction(() => document.querySelector('#detail-content .detail-title')?.textContent?.includes('o/agent-runner'));
    check('clicking dropdown item opens detail after switching scope to all', true);

    // 4. Recent repos when omnibox is empty and focused
    await page.click('#btn-omni-clear');
    await page.waitForSelector('#omni-dropdown:not(.hidden) .omni-dd-title');
    const recentItems = await page.locator('#omni-dropdown .omni-item').allTextContents();
    check('recent dropdown shows MRU order (agent-runner first, react-motion-kit second)',
      recentItems.length >= 2 && recentItems[0].includes('agent-runner') && recentItems[1].includes('react-motion-kit'),
      recentItems.join(' | '));
    await page.locator('#omni-dropdown .omni-item').nth(1).click();
    await page.waitForFunction(() => document.querySelector('#detail-content .detail-title')?.textContent?.includes('o/react-motion-kit'));
    check('clicking recent item opens react-motion-kit', true);

    // 5. Detail Prev / Next navigation
    await page.click('#btn-detail-next');
    await page.waitForFunction(() => document.querySelector('#detail-content .detail-title')?.textContent?.includes('o/three-scenes'));
    check('detail next button advances to next repo in list', true);
    await page.click('#btn-detail-prev');
    await page.waitForFunction(() => document.querySelector('#detail-content .detail-title')?.textContent?.includes('o/react-motion-kit'));
    check('detail prev button returns to previous repo in list', true);

    // 6. Medium (820x650) 2-pane layout + sidebar drawer
    await page.setViewportSize({ width: 820, height: 650 });
    await page.waitForTimeout(100);
    const twoPane = await page.evaluate(() => {
      const sb = getComputedStyle(document.getElementById('sidebar')).display;
      const rp = getComputedStyle(document.getElementById('results-pane')).display;
      const dp = getComputedStyle(document.getElementById('detail-pane')).display;
      return { sb, rp, dp };
    });
    check('medium 820px auto-hides sidebar and keeps 2-pane list+detail visible',
      twoPane.sb === 'none' && twoPane.rp !== 'none' && twoPane.dp !== 'none',
      JSON.stringify(twoPane));

    await page.click('#btn-sidebar-toggle');
    await page.waitForSelector('#app.sidebar-drawer-open');
    await page.keyboard.press('Escape');
    const afterDrawerEsc = await page.evaluate(() => ({
      drawer: document.getElementById('app').classList.contains('sidebar-drawer-open'),
      bar: document.getElementById('app').classList.contains('mode-bar'),
    }));
    check('Esc closes sidebar drawer without entering bar mode', !afterDrawerEsc.drawer && !afterDrawerEsc.bar);

    // 7. Esc cascade & bar mode
    await page.focus('#d-notes');
    await page.keyboard.press('Escape');
    const afterNotesEsc = await page.evaluate(() => ({
      activeTag: document.activeElement?.id || document.activeElement?.tagName,
      bar: document.getElementById('app').classList.contains('mode-bar'),
      msgs: window.__hostMsgs.slice(),
    }));
    check('Esc in #d-notes blurs editor without shrinking or hiding',
      afterNotesEsc.activeTag !== 'd-notes'
        && !afterNotesEsc.bar
        && !afterNotesEsc.msgs.some((m) => m.type === 'bar' || m.type === 'hide'),
      JSON.stringify(afterNotesEsc));

    await page.setViewportSize({ width: 680, height: 600 });
    await page.fill('#omnibox', 'agent');
    await page.waitForSelector('#omni-dropdown:not(.hidden) .omni-item');

    // 1st Esc: closes dropdown
    await page.keyboard.press('Escape');
    check('1st Esc closes omnibox dropdown',
      await page.evaluate(() => document.getElementById('omni-dropdown').classList.contains('hidden')
        && document.getElementById('omnibox').value === 'agent'));

    // 2nd Esc: clears omnibox
    await page.keyboard.press('Escape');
    check('2nd Esc clears omnibox text',
      await page.evaluate(() => document.getElementById('omnibox').value === ''));

    // 3rd Esc: blurs omnibox
    await page.keyboard.press('Escape');
    check('3rd Esc blurs omnibox',
      await page.evaluate(() => document.activeElement?.id !== 'omnibox'));

    // 4th Esc: narrow detail -> back to list
    await page.keyboard.press('Escape');
    check('4th Esc on narrow detail collapses to list',
      await page.evaluate(() => document.getElementById('app').classList.contains('mode-compact')));

    // 5th Esc: enters bar mode
    await page.keyboard.press('Escape');
    const barMsgs = await page.evaluate(() => ({
      bar: document.getElementById('app').classList.contains('mode-bar'),
      last: window.__hostMsgs.at(-1),
    }));
    check('5th Esc enters bar mode and notifies host',
      barMsgs.bar && barMsgs.last?.type === 'bar' && barMsgs.last?.active === true,
      JSON.stringify(barMsgs));

    // 6th Esc: hides to tray
    await page.keyboard.press('Escape');
    const hideMsg = await page.evaluate(() => window.__hostMsgs.at(-1));
    check('6th Esc in bar mode posts hide to host', hideMsg?.type === 'hide', JSON.stringify(hideMsg));

    // Expand button restores from bar mode
    await page.click('#btn-bar-expand');
    const afterExpand = await page.evaluate(() => ({
      bar: document.getElementById('app').classList.contains('mode-bar'),
      last: window.__hostMsgs.at(-1),
    }));
    check('clicking bar expand button exits bar mode',
      !afterExpand.bar && afterExpand.last?.type === 'bar' && afterExpand.last?.active === false,
      JSON.stringify(afterExpand));

    log('all scenarios verified');
  } finally {
    await browser?.close().catch(() => {});
    await stopServer(server);
    fs.rmSync(dataDir, { recursive: true, force: true });
  }

  if (failures > 0) {
    console.error(`[search-and-esc] FAILED with ${failures} failing check(s)`);
    process.exit(1);
  }
  console.log('[search-and-esc] ALL CHECKS PASSED');
}

main().catch((err) => {
  console.error('[search-and-esc] fatal:', err);
  process.exit(1);
});
