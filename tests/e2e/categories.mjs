// Browser check for categories: starts the desktop service
// (`RepoShelf.exe --service`, temp data dir, fake DeepSeek, unreachable
// GitHub), seeds a library through /api/restore, then drives the real UI in
// headless Chromium: AI suggestions -> apply, category bar counts, copy a
// category's links, multi-select -> add/remove category, rename/delete.
// REPO_SHELF_SERVER_BIN points at an existing RepoShelf.exe.
// SCREENSHOT_DIR (optional) saves screenshots of the main states.

import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..', '..');
const shotDir = process.env.SCREENSHOT_DIR || '';
const log = (...a) => console.log('[categories]', ...a);
let failures = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures += 1;
}

const NAMES = ['react-motion-kit', 'three-scenes', 'css-glow', 'quant-backtest', 'ta-indicators', 'ledger-sync', 'agent-runner', 'shader-lab'];

function fakeDeepSeek() {
  const calls = [];
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      calls.push(body);
      const user = JSON.parse(body).messages.find((m) => m.role === 'user').content;
      const assignments = [...user.matchAll(/"id":(\d+),"repo":"o\/([\w-]+)"/g)].map(([, id, name]) => ({
        id: Number(id),
        categories: /quant|ta-|ledger/.test(name) ? ['金融量化'] : /agent/.test(name) ? ['AI 智能体'] : ['前端视觉'],
      }));
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: JSON.stringify({ assignments }) } }] }));
    });
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({ server, calls, port: server.address().port })));
}

function resolveServiceBin() {
  if (process.env.REPO_SHELF_SERVER_BIN) return process.env.REPO_SHELF_SERVER_BIN;
  log('building app/RepoShelf (Release)…');
  const r = spawnSync('dotnet', ['build', 'app/RepoShelf/RepoShelf.csproj', '-c', 'Release', '--nologo', '-v', 'q'], {
    cwd: rootDir, encoding: 'utf8', env: { ...process.env, DOTNET_CLI_UI_LANGUAGE: 'en' },
  });
  if (r.status !== 0) {
    process.stdout.write(`${r.stdout || ''}${r.stderr || ''}`.split('\n').slice(-30).join('\n'));
    throw new Error('dotnet build failed');
  }
  return path.join(rootDir, 'app', 'RepoShelf', 'bin', 'Release', 'net10.0-windows', 'win-x64', 'RepoShelf.exe');
}

function freePort() {
  return new Promise((resolve) => {
    const s = http.createServer();
    s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)); });
  });
}

async function waitForHealth(port) {
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    try { if ((await fetch(`http://127.0.0.1:${port}/api/health`)).ok) return; } catch { /* retry */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('service did not become healthy');
}

const shot = async (page, name) => {
  if (shotDir) await page.screenshot({ path: path.join(shotDir, `${name}.png`) });
};

async function main() {
  const ds = await fakeDeepSeek();
  const port = await freePort();
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'repo-shelf-cat-'));
  const token = 'cat-e2e-token';
  const child = spawn(resolveServiceBin(), ['--service'], {
    env: {
      ...process.env,
      REPO_SHELF_PORT: String(port),
      REPO_SHELF_DATA_DIR: dataDir,
      REPO_SHELF_TOKEN: token,
      REPO_SHELF_GITHUB_API: 'http://127.0.0.1:9', // never reach GitHub
      REPO_SHELF_DEEPSEEK_API: `http://127.0.0.1:${ds.port}`,
    },
    stdio: 'ignore',
  });
  let browser;
  try {
    await waitForHealth(port);
    const base = `http://127.0.0.1:${port}`;
    const headers = { 'x-reposhelf-token': token, 'content-type': 'application/json' };
    const now = new Date().toISOString();
    const repos = NAMES.map((name, i) => ({
      githubId: 1000 + i, owner: 'o', name, fullName: `o/${name}`, htmlUrl: `https://github.com/o/${name}`,
      description: `${name} description`, topics: [], language: 'TypeScript', licenseId: 'MIT', archived: false,
      pushedAt: now, stars: 10 + i, defaultBranch: 'main', readme: `# ${name}`, readmeTruncated: false,
      fetchedAt: now, refreshStatus: 'ok', starredUpstream: false, seenInImport: false, createdAt: now,
      annotation: null,
    }));
    let r = await fetch(`${base}/api/restore?mode=merge`, { method: 'POST', headers, body: JSON.stringify({ app: 'repo-shelf', version: 1, repos }) });
    check('seed library via restore', r.ok, String(r.status));
    await fetch(`${base}/api/settings/deepseek-key`, { method: 'PUT', headers, body: JSON.stringify({ token: 'sk-fake' }) });

    browser = await chromium.launch();
    const context = await browser.newContext({ viewport: { width: 1080, height: 700 }, locale: 'zh-CN' });
    await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: base });
    await context.addInitScript(() => {
      const listeners = [];
      window.chrome = window.chrome || {};
      window.chrome.webview = {
        postMessage() {},
        addEventListener(type, fn) {
          if (type === 'message' && typeof fn === 'function') listeners.push(fn);
        },
        removeEventListener(type, fn) {
          const idx = listeners.indexOf(fn);
          if (idx >= 0) listeners.splice(idx, 1);
        },
      };
      window.__fireWebViewMsg = (data) => {
        for (const fn of listeners) fn({ data });
      };
    });
    const page = await context.newPage();
    page.on('pageerror', (e) => check('no page errors', false, e.message));
    await page.goto(base);
    await page.evaluate(() => localStorage.setItem('repo-shelf-lang', 'zh-CN'));
    await page.reload();
    await page.waitForSelector('#tabs:not(.hidden) .tab[data-tab="library"].active');
    await page.waitForSelector('.result-item');
    check('library tab is default on load', await page.evaluate(() => document.getElementById('app').dataset.tab === 'library'));
    const chipText = async () => page.$$eval('#category-list .cat-chip', (els) => els.map((e) => e.textContent.trim()));
    check('bar shows All and Uncategorized', (await chipText()).some((t) => t.startsWith('全部8')) && (await chipText()).some((t) => t.startsWith('未分类8')), (await chipText()).join(' | '));
    check('category sidebar has no horizontal scrollbar', await page.evaluate(() => {
      const el = document.getElementById('category-list');
      return Boolean(el) && el.scrollWidth <= el.clientWidth;
    }));
    const wideLayout = await page.evaluate(() => {
      const app = document.getElementById('app');
      const detailPane = document.getElementById('detail-pane');
      const resultsPane = document.getElementById('results-pane');
      return {
        compact: app?.classList.contains('mode-compact'),
        detailDisplay: detailPane ? getComputedStyle(detailPane).display : '',
        resultsWidth: resultsPane ? resultsPane.getBoundingClientRect().width : 0,
      };
    });
    check('wide-list mode hides detail pane and widens results when no repo selected',
      wideLayout.compact && wideLayout.detailDisplay === 'none' && wideLayout.resultsWidth > 700,
      JSON.stringify(wideLayout));
    await shot(page, '01-bar-uncategorized');

    // AI suggestions -> apply
    await page.click('#category-list .cat-chip-manage');
    await page.click('#categories-body .cat-ai button');
    await page.waitForSelector('.cat-ai-group', { timeout: 15_000 });
    check('AI request sent only metadata', ds.calls.length === 1 && !ds.calls[0].includes('# react-motion-kit'));
    await shot(page, '02-ai-suggestions');
    await page.click('#categories-body .cat-ai .btn-primary');
    await page.waitForFunction(() => document.querySelectorAll('#categories-body .cat-manage-row').length === 3);
    await page.click('#modal-categories [data-close]');
    const chips = await chipText();
    check('category bar shows counts after apply', chips.includes('前端视觉4') && chips.includes('金融量化3') && chips.includes('AI 智能体1') && !chips.some((t) => t.startsWith('未分类')), chips.join(' | '));
    check('category sidebar still has no horizontal scrollbar after apply', await page.evaluate(() => {
      const el = document.getElementById('category-list');
      return Boolean(el) && el.scrollWidth <= el.clientWidth;
    }));

    // Clicking .result-cat pill on a repo card switches category without expanding #detail-pane
    await page.locator('#results-list .result-item .result-cat', { hasText: '前端视觉' }).first().click();
    await page.waitForFunction(() => document.querySelectorAll('.result-item').length === 4);
    const pillNav = await page.evaluate(() => ({
      activeLabel: document.querySelector('#category-list .cat-chip.active .cat-label')?.textContent?.trim(),
      compact: document.getElementById('app')?.classList.contains('mode-compact'),
      expanded: document.getElementById('app')?.classList.contains('mode-expanded'),
      detailDisplay: getComputedStyle(document.getElementById('detail-pane')).display,
    }));
    check('clicking .result-cat pill filters category without expanding detail pane',
      pillNav.activeLabel === '前端视觉' && pillNav.compact && !pillNav.expanded && pillNav.detailDisplay === 'none',
      JSON.stringify(pillNav));

    // Filter by category, copy its links
    await page.click('#category-list .cat-chip:has-text("金融量化")');
    await page.waitForFunction(() => document.querySelectorAll('.result-item').length === 3);
    await shot(page, '03-category-filtered');
    const copyBtnText = (await page.textContent('#btn-copy-links'))?.trim() || '';
    check('primary copy button label includes item count', copyBtnText.includes('复制全部 3 条链接'), JSON.stringify(copyBtnText));
    await page.click('#btn-copy-links');
    await page.waitForFunction(() => document.getElementById('btn-copy-links')?.classList.contains('copied'));
    check('primary copy button shows .copied feedback', true);
    await page.waitForTimeout(300);
    let clip = await page.evaluate(() => navigator.clipboard.readText());
    const lines = clip.split('\n');
    check('copy links copies the whole category', lines.length === 3 && lines.every((l) => /^https:\/\/github\.com\/o\/(quant|ta-|ledger)/.test(l)), JSON.stringify(clip));

    // Hover copy button on a non-active category copies its links without switching active category
    const aiChip = page.locator('#category-list .cat-chip', { hasText: 'AI 智能体' });
    await aiChip.hover();
    await aiChip.locator('.cat-copy-btn').click();
    await page.waitForTimeout(300);
    clip = await page.evaluate(() => navigator.clipboard.readText());
    const activeCat = await page.locator('#category-list .cat-chip.active .cat-label').textContent();
    check('sidebar hover copy copies non-active category without switching',
      clip.trim() === 'https://github.com/o/agent-runner' && activeCat === '金融量化' && (await page.locator('.result-item').count()) === 3,
      JSON.stringify({ clip, activeCat }));

    // Markdown format
    await page.click('#btn-copy-format');
    await page.click('#copy-format-menu .menu-item:nth-of-type(2)');
    await page.waitForTimeout(300);
    clip = await page.evaluate(() => navigator.clipboard.readText());
    check('markdown format has heading and list', clip.startsWith('## 金融量化 (3)') && clip.includes('- [o/quant-backtest](https://github.com/o/quant-backtest)'), JSON.stringify(clip.slice(0, 120)));

    // Primary #btn-copy-links still deterministically copies pure URLs after Markdown format copy
    await page.click('#btn-copy-links');
    await page.waitForFunction(async () => {
      const text = await navigator.clipboard.readText();
      return text.length > 0 && !text.startsWith('##');
    });
    clip = await page.evaluate(() => navigator.clipboard.readText());
    const pureLines = clip.trim().split(/\r?\n/);
    check('primary copy button still copies pure URLs after Markdown format copy',
      pureLines.length === 3 && pureLines.every((l) => /^https:\/\/github\.com\/o\/(quant|ta-|ledger)[\w-]*$/.test(l)),
      JSON.stringify(clip));

    // Multi-select in All: add two repos to a new category
    await page.click('#category-list .cat-chip:has-text("全部")');
    await page.waitForFunction(() => document.querySelectorAll('.result-item').length === 8);
    await page.click('#btn-select-mode');
    const items = page.locator('.result-item');
    await items.nth(0).click();
    await items.nth(2).click({ modifiers: ['Shift'] });
    check('shift-click selects a range', (await page.textContent('#selection-bar .sel-count')).includes('3'));
    await shot(page, '04-multi-select');
    await page.click('#selection-bar .btn-primary');
    await page.fill('#assign-input', '收藏精选');
    await page.click('#btn-assign-confirm');
    await page.waitForFunction(() => [...document.querySelectorAll('#category-list .cat-chip')].some((e) => e.textContent.trim() === '收藏精选3'));
    check('bulk add creates category with 3 repos', true);

    // Remove one from that category
    await page.click('#category-list .cat-chip:has-text("收藏精选")');
    await page.waitForFunction(() => document.querySelectorAll('.result-item').length === 3);
    await page.locator('.result-item').nth(0).click();
    await page.click('#selection-bar button:has-text("移出")');
    await page.waitForFunction(() => document.querySelectorAll('.result-item').length === 2);
    check('bulk remove takes repo out of category', true);
    await page.click('#btn-select-mode');

    // Rename + delete via manager
    await page.click('#category-list .cat-chip-manage');
    const row = page.locator('.cat-manage-row', { hasText: '收藏精选' });
    await row.locator('button', { hasText: '重命名' }).click();
    await page.fill('.cat-rename-input', '精选');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => [...document.querySelectorAll('.cat-manage-name')].some((e) => e.textContent === '精选'));
    check('rename category', (await chipText()).includes('精选2'), (await chipText()).join(' | '));
    await page.locator('.cat-manage-row', { hasText: '精选' }).locator('button', { hasText: '删除' }).click();
    await page.click('#btn-confirm');
    await page.waitForFunction(() => ![...document.querySelectorAll('.cat-manage-name')].some((e) => e.textContent === '精选'));
    check('delete category', !(await chipText()).some((t) => t.startsWith('精选')));
    await page.click('#modal-categories [data-close]');

    // Sort selector: switch to name (agent-runner first), then stars (shader-lab with 17 stars first)
    await page.waitForFunction(() => document.querySelectorAll('#results-list .result-item').length === 8);
    await page.selectOption('#sort-select', 'name');
    await page.waitForFunction(() => document.querySelector('#results-list .result-item')?.textContent?.includes('agent-runner'));
    await page.selectOption('#sort-select', 'stars');
    await page.waitForFunction(() => document.querySelector('#results-list .result-item')?.textContent?.includes('shader-lab'));
    const topItemText = await page.locator('#results-list .result-item').first().textContent();
    check('sort by stars puts highest stars (17, shader-lab) first',
      Boolean(topItemText?.includes('shader-lab') && topItemText?.includes('17')), topItemText || '');

    // Detail pane quick picks (at 1080x700 3-pane wide view)
    await page.locator('.result-item').first().click();
    await page.waitForSelector('#detail-content #d-tags');
    const picks = await page.$$eval('.annotation-form .cat-chip', (els) => els.map((e) => e.textContent));
    check('detail shows category quick picks', picks.length === 3, picks.join(','));
    await shot(page, '05-detail-picks');

    // Keyboard shortcut `c` in Library copies selected repo URL when focus is outside inputs
    await page.locator('#detail-content .detail-desc').click();
    await page.evaluate(() => {
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    });
    await page.keyboard.press('c');
    await page.waitForTimeout(300);
    clip = await page.evaluate(() => navigator.clipboard.readText());
    check('keyboard shortcut c copies selected repo htmlUrl', clip.trim() === 'https://github.com/o/shader-lab', JSON.stringify(clip));

    // Detail page Copy git clone + Copy URL buttons
    await page.locator('#detail-content .detail-actions button', { hasText: '复制 git clone' }).click();
    await page.waitForTimeout(300);
    clip = await page.evaluate(() => navigator.clipboard.readText());
    check('detail Copy git clone button works', clip.trim() === 'git clone https://github.com/o/shader-lab.git', JSON.stringify(clip));
    await page.locator('#detail-content .detail-actions button', { hasText: '复制链接' }).click();
    await page.waitForTimeout(300);
    clip = await page.evaluate(() => navigator.clipboard.readText());
    check('detail Copy URL button works', clip.trim() === 'https://github.com/o/shader-lab', JSON.stringify(clip));

    // Return to wide list mode before testing scoped hover-copy, category switch reset, narrow strip, and focus-omni
    await page.click('#detail-content .detail-back');
    await page.waitForSelector('#app.mode-compact');

    // Sidebar hover .cat-copy-btn copies full category's pure URLs regardless of active search query or status filter
    await page.fill('#omnibox', 'shader');
    await page.waitForFunction(() => document.querySelectorAll('#results-list .result-item').length === 1);
    await page.click('#btn-filter');
    await page.selectOption('#filter-status', 'adopted');
    await page.waitForFunction(() => document.querySelectorAll('#results-list .result-item').length === 0);
    await page.click('#btn-filter');
    const finChip = page.locator('#category-list .cat-chip', { hasText: '金融量化' });
    await finChip.hover();
    await finChip.locator('.cat-copy-btn').click();
    await page.waitForFunction(async () => (await navigator.clipboard.readText()).includes('quant-backtest'));
    clip = await page.evaluate(() => navigator.clipboard.readText());
    const finLines = clip.trim().split(/\r?\n/);
    check('sidebar hover copy ignores active search query and status filter',
      finLines.length === 3 && finLines.every((l) => /^https:\/\/github\.com\/o\/(quant|ta-|ledger)[\w-]*$/.test(l)),
      JSON.stringify(clip));

    // Clear status filter so search query `shader` shows 1 item, enter selecting mode, check it, then switch category
    await page.click('#status-list .status-chip:has-text("全部")');
    await page.waitForFunction(() => document.querySelectorAll('#results-list .result-item').length === 1);
    await page.click('#btn-select-mode');
    await page.locator('#results-list .result-item').first().click();
    const selBefore = (await page.textContent('#selection-bar .sel-count'))?.trim() || '';
    check('selection bar shows 1 checked item before category switch', selBefore.includes('已选 1 个'), selBefore);
    await page.click('#category-list .cat-chip:has-text("前端视觉") .cat-chip-btn');
    await page.waitForFunction(() => document.querySelectorAll('#results-list .result-item').length === 4);
    const afterSwitch = await page.evaluate(() => ({
      omniValue: document.getElementById('omnibox')?.value,
      count: document.querySelectorAll('#results-list .result-item').length,
      selecting: document.getElementById('app')?.classList.contains('selecting'),
      selText: document.querySelector('#selection-bar .sel-count')?.textContent?.trim(),
      checkedCount: document.querySelectorAll('#results-list .result-item.checked').length,
    }));
    check('switching category clears stale search query and stale checked selection while staying in selecting mode',
      afterSwitch.omniValue === '' && afterSwitch.count === 4 && afterSwitch.selecting
        && afterSwitch.selText?.includes('已选 0 个') && afterSwitch.checkedCount === 0,
      JSON.stringify(afterSwitch));
    await page.click('#btn-select-mode');

    // Narrow viewport (820x650) shows #category-strip and clicking a strip pill switches category
    await page.setViewportSize({ width: 820, height: 650 });
    await page.waitForFunction(() => {
      const wrap = document.getElementById('category-strip-wrap');
      const strip = document.getElementById('category-strip');
      return Boolean(wrap && strip) && getComputedStyle(wrap).display !== 'none' && getComputedStyle(strip).display !== 'none';
    });
    check('narrow viewport (820x650) shows #category-strip when no repo is selected', true);
    await page.locator('#category-strip .strip-chip', { hasText: '金融量化' }).click();
    await page.waitForFunction(() => document.querySelectorAll('#results-list .result-item').length === 3);
    const stripActive = await page.locator('#category-strip .strip-chip.active .strip-label').textContent();
    check('clicking #category-strip pill switches category', stripActive === '金融量化', JSON.stringify(stripActive));

    // Programmatic focus-omni message focuses #omnibox WITHOUT auto-opening #omni-dropdown Recent overlay
    await page.evaluate(() => {
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    });
    const hasRecent = await page.evaluate(() => {
      try { return JSON.parse(localStorage.getItem('repo-shelf-recent') || '[]').length > 0; }
      catch { return false; }
    });
    check('recent history is populated after opening a repo', hasRecent);
    await page.evaluate(() => window.__fireWebViewMsg({ type: 'focus-omni' }));
    const afterFocusMsg = await page.evaluate(() => ({
      focused: document.activeElement === document.getElementById('omnibox'),
      ddHidden: document.getElementById('omni-dropdown')?.classList.contains('hidden'),
    }));
    check('programmatic focus-omni focuses #omnibox without opening #omni-dropdown',
      afterFocusMsg.focused && afterFocusMsg.ddHidden === true,
      JSON.stringify(afterFocusMsg));
    await page.click('#omnibox');
    await page.waitForSelector('#omni-dropdown:not(.hidden) .omni-item');
    check('clicking #omnibox opens #omni-dropdown Recent overlay', true);
  } finally {
    await browser?.close();
    child.kill();
    spawnSync('taskkill', ['/pid', String(child.pid), '/t', '/f']);
    ds.server.close();
    try { fs.rmSync(dataDir, { recursive: true, force: true }); } catch { /* file lock */ }
  }
  console.log(failures === 0 ? 'ALL PASS' : `${failures} FAILED`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((e) => { console.error(e); process.exit(1); });
