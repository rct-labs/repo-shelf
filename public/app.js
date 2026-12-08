import { marked } from '/vendor/marked.esm.js';
import DOMPurify from '/vendor/purify.es.mjs';
import { t, getLanguage, setLanguage, detectLanguage, LANGUAGES } from '/i18n.js';
import { mount as mountFeed } from '/discover.js';
import { mount as mountProjects } from '/projects.js';
import { resolveReadmeResources } from '/readme-urls.js';
import { mountCategories, categoryHue, copyText } from '/categories.js';

const TOKEN = document.querySelector('meta[name="repo-shelf-token"]')?.content || '';

// Theme: dark (default) / light, persisted in localStorage, mirrored to the host shell.
const THEME_KEY = 'repo-shelf-theme';
const SORT_KEY = 'repo-shelf-sort';
const SIDEBAR_KEY = 'repo-shelf-sidebar';
const RECENT_KEY = 'repo-shelf-recent';
const SORT_OPTIONS = ['saved', 'stars', 'pushed', 'name'];
const MAX_RECENT = 5;
const OMNI_LIMIT = 10;

// Function declaration: hoisted, safe to call during module init.
function hostNotify(msg) {
  try { window.chrome?.webview?.postMessage(msg); } catch { /* not hosted in WebView2 */ }
}

function applyTheme(theme) {
  const t = theme === 'light' ? 'light' : 'dark';
  document.documentElement.dataset.theme = t;
  localStorage.setItem(THEME_KEY, t);
  hostNotify({ type: 'theme', mode: t });
}
applyTheme(localStorage.getItem(THEME_KEY) || 'dark');

DOMPurify.addHook('afterSanitizeAttributes', (node) => {
  if (node.tagName === 'A') {
    node.setAttribute('target', '_blank');
    node.setAttribute('rel', 'noopener noreferrer');
  }
});

// ---------------------------------------------------------------------------
// API helper
// ---------------------------------------------------------------------------

class ApiError extends Error {
  constructor(status, body) {
    super(body?.error?.message || `HTTP ${status}`);
    this.code = body?.error?.code || 'unknown';
    this.status = status;
    this.retryable = Boolean(body?.error?.retryable);
  }
}

async function api(path, { method = 'GET', body } = {}) {
  let res;
  try {
    res = await fetch(path, {
      method,
      headers: {
        'x-reposhelf-token': TOKEN,
        ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, { error: { code: 'service_offline', message: t('loadError') } });
  }
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.ok) throw new ApiError(res.status, json);
  return json.data;
}

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

const storedSort = localStorage.getItem(SORT_KEY);

const state = {
  q: '',
  filters: { status: '', tag: '', language: '', project: '', archived: '', untagged: '' },
  sort: SORT_OPTIONS.includes(storedSort) ? storedSort : 'saved',
  items: [],
  total: 0,
  offset: 0,
  pageSize: 50,
  selectedId: null,
  selectedRepo: null,
  activeJobId: null,
  jobTimer: null,
  libraryEmpty: false,
  detected: null, // { valid, fullName, found, repo }
  discover: false, // backend reports features.discover (desktop service only)
  categorize: false, // backend reports features.categorize (AI category suggestions)
  tab: 'library', // feed | library | projects
};

const $ = (sel) => document.querySelector(sel);

// ---------------------------------------------------------------------------
// i18n
// ---------------------------------------------------------------------------

const STATUS_KEYS = ['inbox', 'to_investigate', 'tried', 'adopted', 'dismissed'];

function applyStaticI18n() {
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    el.textContent = t(el.dataset.i18n);
  });
  $('#omnibox').placeholder = t('omniboxPlaceholder');
  $('#settings-gh-token').placeholder = t('settingsTokenPlaceholder');
  $('#settings-ds-key').placeholder = t('settingsTokenPlaceholderShort');
  $('#btn-filter').title = t('filters');
  const sidebarBtn = $('#btn-sidebar-toggle');
  if (sidebarBtn) {
    sidebarBtn.title = t('sidebarToggle');
    sidebarBtn.setAttribute('aria-label', t('sidebarToggle'));
  }
  const expandBtn = $('#btn-bar-expand');
  if (expandBtn) {
    expandBtn.title = t('barExpand');
    expandBtn.setAttribute('aria-label', t('barExpand'));
  }
}

function fillLanguageSwitch() {
  const select = $('#lang-switch');
  select.innerHTML = '';
  for (const { id, label } of LANGUAGES) {
    select.append(new Option(label, id));
  }
  select.value = getLanguage();
}

function fillStaticSelects() {
  const archived = $('#filter-archived');
  const currentA = archived.value;
  archived.innerHTML = '';
  archived.append(new Option(`${t('filterArchived')}: ${t('archivedAny')}`, ''));
  archived.append(new Option(t('archivedYes'), 'true'));
  archived.append(new Option(t('archivedNo'), 'false'));
  archived.value = currentA;

  const mode = $('#restore-mode');
  const currentMode = mode.value;
  mode.innerHTML = '';
  mode.append(new Option(t('restoreMerge'), 'merge'));
  mode.append(new Option(t('restoreOverwrite'), 'overwrite'));
  mode.value = currentMode || 'merge';

  const status = $('#filter-status');
  const current = status.value;
  status.innerHTML = '';
  status.append(new Option(`${t('filterStatus')}: ${t('archivedAny')}`, ''));
  for (const s of STATUS_KEYS) status.append(new Option(t(`status_${s}`), s));
  status.value = current;

  const sort = $('#sort-select');
  if (sort) {
    sort.innerHTML = '';
    for (const s of SORT_OPTIONS) sort.append(new Option(t(`sort_${s}`), s));
    sort.value = state.sort;
  }

  $('#btn-clear-filters').textContent = t('clearFilters');
}

function applyI18n() {
  applyStaticI18n();
  fillLanguageSwitch();
  fillStaticSelects();
}

// ---------------------------------------------------------------------------
// Toast + confirm
// ---------------------------------------------------------------------------

let toastTimer = null;
let toastClearTimer = null;
function toast(message, action) {
  const el = $('#toast');
  clearTimeout(toastTimer);
  clearTimeout(toastClearTimer);
  const hideToast = () => {
    el.classList.add('hidden');
    toastClearTimer = setTimeout(() => {
      if (el.classList.contains('hidden')) el.textContent = '';
    }, 250);
  };
  el.textContent = message;
  if (action) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-link btn-sm toast-action';
    btn.textContent = action.label;
    btn.addEventListener('click', () => {
      hideToast();
      action.onClick();
    });
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.id = 'btn-toast-close';
    closeBtn.className = 'btn-toast-close';
    closeBtn.setAttribute('aria-label', t('close'));
    closeBtn.textContent = '×';
    closeBtn.addEventListener('click', hideToast);
    el.append(' ', btn, ' ', closeBtn);
  }
  el.classList.remove('hidden');
  if (!action) {
    toastTimer = setTimeout(hideToast, 2600);
  }
}

// confirmLabel/danger default to the destructive "Delete" button; pass them for
// non-destructive confirmations (e.g. sending project files to DeepSeek).
function confirmDialog({ title, message, confirmLabel = t('confirm'), danger = true }) {
  return new Promise((resolve) => {
    const dialog = $('#modal-confirm');
    $('#confirm-title').textContent = title;
    $('#confirm-message').textContent = message;
    const btn = $('#btn-confirm');
    btn.textContent = confirmLabel;
    btn.classList.toggle('btn-danger', danger);
    btn.classList.toggle('btn-primary', !danger);
    const cleanup = () => {
      btn.removeEventListener('click', onClick);
      dialog.removeEventListener('close', onClose);
    };
    const onClick = () => { cleanup(); dialog.close(); resolve(true); };
    const onClose = () => { cleanup(); resolve(false); };
    btn.addEventListener('click', onClick);
    dialog.addEventListener('close', onClose);
    dialog.showModal();
  });
}

// ---------------------------------------------------------------------------
// Modes (compact <-> expanded)
// ---------------------------------------------------------------------------

function expandApp() {
  const app = $('#app');
  app.classList.remove('mode-compact');
  app.classList.add('mode-expanded');
  $('#detail-pane').classList.remove('hidden');
  cats?.updateCopyButton?.();
}

function collapseApp() {
  const app = $('#app');
  app.classList.remove('mode-expanded');
  app.classList.add('mode-compact');
  $('#detail-pane').classList.add('hidden');
  state.selectedId = null;
  state.selectedRepo = null;
  document.querySelectorAll('.result-item.active').forEach((el) => el.classList.remove('active'));
  cats?.updateCopyButton?.();
}

// ---------------------------------------------------------------------------
// Tabs (Recommendations / Library / Projects; discovery tabs desktop-only)
// ---------------------------------------------------------------------------

let feed = null;
let projects = null;

function switchTab(tab) {
  if (!state.discover) tab = 'library';
  if ($('#app').classList.contains('mode-bar')) exitBarMode({ focusOmni: false });
  const previous = state.tab;
  state.tab = tab;
  const app = $('#app');
  app.dataset.tab = tab;
  document.querySelectorAll('#tabs .tab').forEach((b) => {
    const on = b.dataset.tab === tab;
    b.classList.toggle('active', on);
    b.setAttribute('aria-selected', String(on));
  });
  $('#feed-pane').classList.toggle('hidden', tab !== 'feed');
  $('#projects-pane').classList.toggle('hidden', tab !== 'projects');
  if (tab !== 'library' && app.classList.contains('mode-expanded')) collapseApp();
  if (previous === 'feed' && tab !== 'feed') feed?.hide();
  if (previous === 'projects' && tab !== 'projects') projects?.hide();
  if (tab === 'feed') feed?.show();
  if (tab === 'projects') projects?.show();
}

function openRepoInLibrary(id) {
  switchTab('library');
  selectRepo(id);
}

function initDiscovery() {
  const ctx = {
    api,
    toast,
    confirmDialog,
    fmtTime,
    openRepo: openRepoInLibrary,
    onLibraryChanged: () => loadFilters().then(() => runSearch()),
  };
  feed = mountFeed($('#feed-pane'), ctx);
  projects = mountProjects($('#projects-pane'), ctx);
  $('#tabs').classList.remove('hidden');
  document.querySelectorAll('#tabs .tab').forEach((b) => {
    b.addEventListener('click', () => switchTab(b.dataset.tab));
  });
}

// ---------------------------------------------------------------------------
// Search + results
// ---------------------------------------------------------------------------

const LANG_COLORS = {
  TypeScript: '#3178c6',
  JavaScript: '#f1e05a',
  Python: '#3572A5',
  Rust: '#dea584',
  Go: '#00ADD8',
  'C#': '#178600',
  'C++': '#f34b7d',
  C: '#555555',
  Java: '#b07219',
  HTML: '#e34c26',
  CSS: '#563d7c',
  Shell: '#89e051',
  Ruby: '#701516',
  Swift: '#F05138',
  Kotlin: '#A97BFF',
  Dart: '#00B4AB',
  Vue: '#41b883',
  Svelte: '#ff3e00',
};

function svgEl(viewBox, size, pathD) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', viewBox);
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('fill', 'currentColor');
  path.setAttribute('d', pathD);
  svg.append(path);
  return svg;
}

function statusDot(status) {
  const dot = document.createElement('span');
  dot.className = `dot dot-${status}`;
  dot.title = t(`status_${status}`);
  return dot;
}

function formatStars(n) {
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  return String(n);
}

function renderResults({ append = false } = {}) {
  const list = $('#results-list');
  if (!append) {
    list.innerHTML = '';
    $('#results-pane')?.classList.remove('is-scrolled');
  }
  const frag = document.createDocumentFragment();
  const slice = append ? state.items.slice(-state.pageSize) : state.items;
  for (const item of slice) {
    const { repo, snippet } = item;
    const li = document.createElement('li');
    li.className = 'result-item' + (repo.id === state.selectedId ? ' active' : '');
    li.dataset.id = repo.id;
    li.draggable = !cats?.selecting;
    li.addEventListener('dragstart', (e) => {
      if (cats?.selecting) {
        e.preventDefault();
        return;
      }
      e.dataTransfer.setData('text/plain', String(repo.id));
      e.dataTransfer.effectAllowed = 'copy';
    });

    const head = document.createElement('div');
    head.className = 'result-head';

    const name = document.createElement('div');
    name.className = 'result-name';
    const check = document.createElement('input');
    check.type = 'checkbox';
    check.className = 'result-check';
    check.tabIndex = -1;
    check.checked = Boolean(cats?.isSelected(repo.id));
    check.setAttribute('aria-label', repo.fullName);
    if (check.checked) li.classList.add('checked');
    name.append(check, statusDot(repo.annotation.status));
    const owner = document.createElement('span');
    owner.className = 'owner';
    owner.textContent = `${repo.owner}/`;
    name.append(owner, document.createTextNode(repo.name));
    head.append(name);

    const right = document.createElement('div');
    right.className = 'result-right';
    if (repo.stars != null) {
      const stars = document.createElement('span');
      stars.className = 'result-stars';
      stars.textContent = `★ ${formatStars(repo.stars)}`;
      stars.title = `${repo.stars.toLocaleString()} ★`;
      right.append(stars);
    }
    const rowActions = document.createElement('div');
    rowActions.className = 'row-actions';
    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'row-action-btn';
    copyBtn.title = t('copyUrl');
    copyBtn.setAttribute('aria-label', t('copyUrl'));
    copyBtn.append(svgEl('0 0 16 16', 13, 'M5 1.5h7.5A1.5 1.5 0 0 1 14 3v8.5h-1.5V3H5zM2 5.5A1.5 1.5 0 0 1 3.5 4h6A1.5 1.5 0 0 1 11 5.5v8A1.5 1.5 0 0 1 9.5 15h-6A1.5 1.5 0 0 1 2 13.5zm1.5 0v8h6v-8z'));
    copyBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      copyText(repo.htmlUrl).then((ok) => toast(ok ? t('copiedUrl') : t('errorGeneric')));
    });
    const openLink = document.createElement('a');
    openLink.className = 'row-action-btn';
    openLink.href = repo.htmlUrl;
    openLink.target = '_blank';
    openLink.rel = 'noopener noreferrer';
    openLink.title = t('openOnGithub');
    openLink.setAttribute('aria-label', t('openOnGithub'));
    openLink.append(svgEl('0 0 16 16', 13, 'M3.75 2h3.5a.75.75 0 0 1 0 1.5h-3.5a.25.25 0 0 0-.25.25v8.5c0 .138.112.25.25.25h8.5a.25.25 0 0 0 .25-.25v-3.5a.75.75 0 0 1 1.5 0v3.5A1.75 1.75 0 0 1 12.25 14h-8.5A1.75 1.75 0 0 1 2 12.25v-8.5C2 2.784 2.784 2 3.75 2Zm6.854-1h4.146a.25.25 0 0 1 .25.25v4.146a.25.25 0 0 1-.427.177L13.03 4.03 9.28 7.78a.75.75 0 0 1-1.06-1.06l3.75-3.75-1.543-1.543A.25.25 0 0 1 10.604 1Z'));
    openLink.addEventListener('click', (e) => e.stopPropagation());
    rowActions.append(copyBtn, openLink);
    right.append(rowActions);
    head.append(right);
    li.append(head);

    if (!snippet) {
      const reasonText = (repo.annotation.reason || '').trim();
      const descText = (repo.description || '').trim();
      if (reasonText && descText && reasonText !== descText) {
        const reasonEl = document.createElement('div');
        reasonEl.className = 'result-reason';
        reasonEl.textContent = reasonText;
        li.append(reasonEl);
        const descEl = document.createElement('div');
        descEl.className = 'result-desc';
        descEl.textContent = descText;
        li.append(descEl);
      } else {
        const summary = reasonText || descText;
        if (summary) {
          const desc = document.createElement('div');
          desc.className = 'result-desc';
          desc.textContent = summary;
          li.append(desc);
        }
      }
    }

    const meta = document.createElement('div');
    meta.className = 'result-meta';
    if (repo.language) {
      const langWrap = document.createElement('span');
      langWrap.style.display = 'inline-flex';
      langWrap.style.alignItems = 'center';
      langWrap.style.gap = '4px';
      const langDot = document.createElement('span');
      langDot.className = 'lang-dot';
      if (LANG_COLORS[repo.language]) langDot.style.background = LANG_COLORS[repo.language];
      langWrap.append(langDot, document.createTextNode(repo.language));
      meta.append(langWrap);
    }
    if (repo.archived) meta.append(badgeEl(t('archivedYes'), 'warn'));
    if (repo.stale) meta.append(badgeEl(t('stale'), 'warn'));
    const tags = repo.annotation.tags || [];
    if (tags.length) {
      const cbox = document.createElement('span');
      cbox.className = 'result-cats';
      for (const tag of tags) {
        const c = document.createElement('button');
        c.type = 'button';
        c.className = `result-cat${state.filters.tag === tag ? ' active' : ''}`;
        c.dataset.hue = String(categoryHue(tag));
        c.title = t('catFilterBy', { name: tag });
        c.textContent = tag;
        c.addEventListener('click', (e) => {
          if (cats?.selecting) return;
          e.stopPropagation();
          setCategory({ tag, untagged: '' });
        });
        cbox.append(c);
      }
      meta.append(cbox);
    }
    if (meta.childNodes.length) li.append(meta);

    if (snippet) {
      const sn = document.createElement('div');
      sn.className = 'result-snippet';
      sn.innerHTML = snippet; // server-escaped, contains only <mark> markup
      li.append(sn);
    }
    li.addEventListener('click', (e) => {
      if (cats?.selecting) {
        e.preventDefault();
        cats.toggle(repo, e.shiftKey);
        return;
      }
      selectRepo(repo.id);
    });
    frag.append(li);
  }
  list.append(frag);

  $('#results-count').textContent = t('resultsCount', { count: state.total });
  $('#results-more').classList.toggle('hidden', state.items.length >= state.total);

  const stateBlock = $('#results-state');
  if (state.total === 0) {
    stateBlock.innerHTML = '';
    const msg = document.createElement('div');
    msg.textContent = state.libraryEmpty && !state.q && !hasActiveFilters()
      ? t('emptyLibrary')
      : t('emptyResults');
    stateBlock.append(msg);
    if (state.q && (state.filters.tag || state.filters.untagged)) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn-sm btn-primary';
      btn.style.marginTop = '12px';
      btn.textContent = t('searchAllRepos');
      btn.addEventListener('click', () => setCategory({ tag: '', untagged: '' }));
      stateBlock.append(btn);
    }
    stateBlock.classList.remove('hidden');
  } else {
    stateBlock.classList.add('hidden');
  }
  cats?.onResultsRendered();
}

function hasActiveFilters() {
  return Object.values(state.filters).some(Boolean);
}

function toggleOmniClear() {
  $('#btn-omni-clear')?.classList.toggle('hidden', !$('#omnibox').value);
}

// ---------------------------------------------------------------------------
// Recent repos + Omnibox Quick-Switcher dropdown
// ---------------------------------------------------------------------------

function loadRecent() {
  try {
    const raw = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
    return Array.isArray(raw) ? raw.slice(0, MAX_RECENT) : [];
  } catch {
    return [];
  }
}

function saveRecent() {
  try { localStorage.setItem(RECENT_KEY, JSON.stringify(omni.recent)); } catch { /* ignore */ }
}

function recordRecent(repo) {
  if (!repo || repo.id == null) return;
  const entry = {
    id: repo.id,
    owner: repo.owner,
    name: repo.name,
    fullName: repo.fullName,
    stars: repo.stars ?? null,
    description: repo.description || '',
    annotation: {
      status: repo.annotation?.status || 'inbox',
      tags: Array.isArray(repo.annotation?.tags) ? repo.annotation.tags.slice(0, 3) : [],
      reason: repo.annotation?.reason || '',
    },
  };
  omni.recent = [entry, ...omni.recent.filter((r) => r.id !== repo.id)].slice(0, MAX_RECENT);
  saveRecent();
}

function removeRecent(id) {
  const next = omni.recent.filter((r) => r.id !== id);
  if (next.length !== omni.recent.length) {
    omni.recent = next;
    saveRecent();
  }
}

const omni = {
  open: false,
  mode: 'recent', // 'recent' | 'search' | 'url'
  scope: 'all',   // 'all' | 'category'
  query: '',
  items: [],
  total: 0,
  activeIndex: -1,
  seq: 0,
  recent: loadRecent(),
};

function hasCategoryFilter() {
  return Boolean(state.filters.tag || state.filters.untagged);
}

function activeCategoryLabel() {
  return state.filters.untagged ? t('catUncategorized') : state.filters.tag;
}

function openOmniDropdown() {
  const dd = $('#omni-dropdown');
  if (!dd || $('#app').classList.contains('mode-bar')) return;
  omni.open = true;
  dd.classList.remove('hidden');
}

function closeOmniDropdown() {
  const dd = $('#omni-dropdown');
  omni.open = false;
  omni.activeIndex = -1;
  dd?.classList.add('hidden');
}

function setOmniActive(index) {
  if (!omni.items.length) {
    omni.activeIndex = -1;
    return;
  }
  const len = omni.items.length;
  omni.activeIndex = ((index % len) + len) % len;
  const rows = $('#omni-dropdown')?.querySelectorAll('.omni-item') || [];
  rows.forEach((row, idx) => {
    const on = idx === omni.activeIndex;
    row.classList.toggle('active', on);
    row.setAttribute('aria-selected', String(on));
    if (on) row.scrollIntoView({ block: 'nearest' });
  });
}

function renderOmniItemRow(item, idx) {
  const { repo, snippet } = item;
  const row = document.createElement('div');
  row.className = 'omni-item' + (idx === omni.activeIndex ? ' active' : '');
  row.setAttribute('role', 'option');
  row.setAttribute('aria-selected', String(idx === omni.activeIndex));
  row.dataset.id = String(repo.id);

  const head = document.createElement('div');
  head.className = 'omni-item-head';

  const name = document.createElement('div');
  name.className = 'omni-item-name';
  name.append(statusDot(repo.annotation?.status || 'inbox'));
  const owner = document.createElement('span');
  owner.className = 'owner';
  owner.textContent = `${repo.owner}/`;
  name.append(owner, document.createTextNode(repo.name));
  head.append(name);

  const right = document.createElement('div');
  right.className = 'omni-item-right';
  const tags = repo.annotation?.tags || [];
  if (tags.length) {
    const cbox = document.createElement('span');
    cbox.className = 'omni-item-cats';
    for (const tag of tags.slice(0, 2)) {
      const c = document.createElement('span');
      c.className = 'result-cat';
      c.dataset.hue = String(categoryHue(tag));
      c.textContent = tag;
      cbox.append(c);
    }
    right.append(cbox);
  }
  if (repo.stars != null) {
    const stars = document.createElement('span');
    stars.className = 'result-stars';
    stars.textContent = `★ ${formatStars(repo.stars)}`;
    stars.title = `${repo.stars.toLocaleString()} ★`;
    right.append(stars);
  }
  head.append(right);
  row.append(head);

  if (snippet) {
    const sn = document.createElement('div');
    sn.className = 'omni-item-snippet';
    sn.innerHTML = snippet; // server-escaped, contains only <mark> markup
    row.append(sn);
  } else {
    const summary = (repo.annotation?.reason || repo.description || '').trim();
    if (summary) {
      const desc = document.createElement('div');
      desc.className = 'omni-item-desc';
      desc.textContent = summary;
      row.append(desc);
    }
  }

  row.addEventListener('mouseenter', () => setOmniActive(idx));
  row.addEventListener('click', () => openRepoFromOmni(repo.id));
  return row;
}

function renderOmniDropdown() {
  const dd = $('#omni-dropdown');
  if (!dd) return;
  dd.innerHTML = '';

  if (omni.mode === 'url') {
    const d = state.detected;
    if (!d?.valid) {
      closeOmniDropdown();
      return;
    }
    const card = document.createElement('div');
    card.className = 'omni-dd-url';
    const info = document.createElement('div');
    info.className = 'omni-dd-url-info';
    info.append(t('repoDetected') + ' ');
    const code = document.createElement('span');
    code.className = 'mono';
    code.textContent = d.fullName;
    info.append(code);
    if (d.found) {
      info.append(badgeEl(t('alreadySaved'), 'ok'));
    } else {
      const cat = cats?.activeCategory();
      if (cat) info.append(badgeEl(t('catSaveInto', { name: cat }), 'ok'));
    }
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-primary btn-sm';
    btn.textContent = d.found ? t('openIt') : t('saveIt');
    btn.addEventListener('click', () => {
      closeOmniDropdown();
      if (d.found) {
        $('#omnibox').value = '';
        state.detected = null;
        renderSaveBanner();
        toggleOmniClear();
        state.q = '';
        if (state.tab === 'library') runSearch();
        openRepoFromOmni(d.repo.id);
      } else {
        saveDetected();
      }
    });
    card.append(info, btn);
    dd.append(card);
    return;
  }

  if (omni.mode === 'recent') {
    const head = document.createElement('div');
    head.className = 'omni-dd-head';
    const title = document.createElement('span');
    title.className = 'omni-dd-title';
    title.textContent = t('omniRecent');
    head.append(title);
    dd.append(head);

    const list = document.createElement('div');
    list.className = 'omni-dd-list';
    omni.items.forEach((item, idx) => list.append(renderOmniItemRow(item, idx)));
    dd.append(list);
    return;
  }

  // Search mode
  const head = document.createElement('div');
  head.className = 'omni-dd-head';
  const countSpan = document.createElement('span');
  countSpan.textContent = t('resultsCount', { count: omni.total });
  head.append(countSpan);

  if (hasCategoryFilter()) {
    const tabs = document.createElement('div');
    tabs.className = 'omni-scope-tabs';
    const allBtn = document.createElement('button');
    allBtn.type = 'button';
    allBtn.className = 'omni-scope-btn' + (omni.scope === 'all' ? ' active' : '');
    allBtn.textContent = t('omniScopeAll');
    allBtn.addEventListener('click', () => {
      omni.scope = 'all';
      queryOmniDropdown($('#omnibox').value.trim());
    });
    const catBtn = document.createElement('button');
    catBtn.type = 'button';
    catBtn.className = 'omni-scope-btn' + (omni.scope === 'category' ? ' active' : '');
    catBtn.textContent = t('omniScopeCurrent', { name: activeCategoryLabel() });
    catBtn.addEventListener('click', () => {
      omni.scope = 'category';
      queryOmniDropdown($('#omnibox').value.trim());
    });
    tabs.append(allBtn, catBtn);
    head.append(tabs);
  }
  dd.append(head);

  if (omni.items.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'omni-dd-empty';
    const msg = document.createElement('div');
    msg.textContent = t('omniEmpty');
    empty.append(msg);
    if (omni.scope === 'category' && hasCategoryFilter()) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn-sm btn-primary';
      btn.textContent = t('searchAllRepos');
      btn.addEventListener('click', () => {
        omni.scope = 'all';
        queryOmniDropdown($('#omnibox').value.trim());
      });
      empty.append(btn);
    }
    dd.append(empty);
    return;
  }

  const list = document.createElement('div');
  list.className = 'omni-dd-list';
  omni.items.forEach((item, idx) => list.append(renderOmniItemRow(item, idx)));
  dd.append(list);

  const foot = document.createElement('div');
  foot.className = 'omni-dd-foot';
  const hint = document.createElement('span');
  hint.textContent = t('omniHint');
  const viewAllBtn = document.createElement('button');
  viewAllBtn.type = 'button';
  viewAllBtn.className = 'btn btn-link omni-dd-view-all';
  viewAllBtn.textContent = t('omniViewAll', { count: omni.total });
  viewAllBtn.addEventListener('click', viewAllInList);
  foot.append(hint, viewAllBtn);
  dd.append(foot);
}

async function queryOmniDropdown(text) {
  const seq = ++omni.seq;
  const params = new URLSearchParams();
  params.set('q', text);
  if (omni.scope === 'category' && hasCategoryFilter()) {
    if (state.filters.tag) params.set('tag', state.filters.tag);
    if (state.filters.untagged) params.set('untagged', state.filters.untagged);
  }
  if (state.sort && state.sort !== 'saved') params.set('sort', state.sort);
  params.set('limit', String(OMNI_LIMIT));
  params.set('offset', '0');
  try {
    const data = await api(`/api/repos?${params}`);
    if (seq !== omni.seq) return;
    if ($('#omnibox').value.trim() !== text) return;
    omni.mode = 'search';
    omni.query = text;
    omni.items = data.items || [];
    omni.total = data.total ?? omni.items.length;
    omni.activeIndex = omni.items.length ? 0 : -1;
    renderOmniDropdown();
    openOmniDropdown();
  } catch { /* ignore transient search errors in dropdown */ }
}

function showRecentDropdown() {
  if (!omni.recent.length) {
    closeOmniDropdown();
    return;
  }
  omni.mode = 'recent';
  omni.query = '';
  omni.items = omni.recent.map((repo) => ({ repo, snippet: '' }));
  omni.total = omni.items.length;
  omni.activeIndex = -1;
  renderOmniDropdown();
  openOmniDropdown();
}

async function openRepoFromOmni(id) {
  closeOmniDropdown();
  if (state.tab !== 'library') switchTab('library');
  $('#omnibox')?.blur();
  await selectRepo(id);
  document.querySelector(`#results-list .result-item[data-id="${id}"]`)?.scrollIntoView({ block: 'nearest' });
}

function viewAllInList() {
  const text = $('#omnibox').value.trim();
  closeOmniDropdown();
  if (state.tab !== 'library') switchTab('library');
  if (omni.scope === 'all' && hasCategoryFilter()) {
    state.filters.tag = '';
    state.filters.untagged = '';
    $('#filter-tag').value = '';
    renderChips();
    cats?.renderBar();
  }
  state.q = text;
  if (window.innerWidth < 720 && $('#app').classList.contains('mode-expanded')) collapseApp();
  $('#omnibox')?.blur();
  runSearch();
}

function clearOmnibox() {
  clearTimeout(searchDebounce);
  $('#omnibox').value = '';
  state.q = '';
  state.detected = null;
  renderSaveBanner();
  toggleOmniClear();
  closeOmniDropdown();
  if (state.tab === 'library') runSearch();
}

function buildListParams(overrides = null) {
  const params = new URLSearchParams();
  if (state.q) params.set('q', state.q);
  const filters = overrides ? { ...state.filters, ...overrides } : state.filters;
  for (const [k, v] of Object.entries(filters)) if (v) params.set(k, v);
  if (state.sort && state.sort !== 'saved') params.set('sort', state.sort);
  return params;
}

async function runSearch({ append = false } = {}) {
  if (!append) {
    state.offset = 0;
    state.items = [];
  }
  const params = buildListParams();
  params.set('limit', String(state.pageSize));
  params.set('offset', String(state.offset));
  try {
    const data = await api(`/api/repos?${params}`);
    state.total = data.total;
    state.items = append ? state.items.concat(data.items) : data.items;
    renderResults({ append });
  } catch (err) {
    const stateBlock = $('#results-state');
    stateBlock.textContent = err.retryable ? `${err.message} ${t('retryableHint')}` : err.message;
    stateBlock.classList.remove('hidden');
  }
}

let searchDebounce = null;
let lookupSeq = 0;

function onOmniboxInput() {
  if ($('#app').classList.contains('mode-bar')) exitBarMode({ focusOmni: false });
  toggleOmniClear();
  if ($('#omnibox').value.trim() && omni.mode === 'recent') {
    omni.items = [];
    closeOmniDropdown();
  }
  clearTimeout(searchDebounce);
  searchDebounce = setTimeout(async () => {
    const text = $('#omnibox').value.trim();
    if (!text) {
      state.detected = null;
      state.q = '';
      renderSaveBanner();
      if (state.tab === 'library') runSearch();
      if (document.activeElement === $('#omnibox')) showRecentDropdown();
      else closeOmniDropdown();
      return;
    }
    const looksLikeUrl = /github\.com|^[a-z0-9-]+\/[a-z0-9._-]+$/i.test(text);
    if (looksLikeUrl) {
      const seq = ++lookupSeq;
      try {
        const data = await api(`/api/repos/lookup?url=${encodeURIComponent(text)}`);
        if (seq !== lookupSeq) return; // stale
        if (data.valid) {
          state.detected = data;
          state.q = '';
          renderSaveBanner();
          omni.mode = 'url';
          omni.items = [];
          omni.total = 0;
          omni.activeIndex = -1;
          renderOmniDropdown();
          openOmniDropdown();
          if (state.tab === 'library') renderResults();
          return;
        }
      } catch { /* fall through to search */ }
    }
    state.detected = null;
    renderSaveBanner();
    state.q = text;
    if (!hasCategoryFilter()) omni.scope = 'all';
    queryOmniDropdown(text);
    if (state.tab === 'library') runSearch();
  }, 150);
}

function renderSaveBanner() {
  const banner = $('#save-banner');
  const d = state.detected;
  if (!d || !d.valid) {
    banner.classList.add('hidden');
    return;
  }
  banner.classList.remove('hidden');
  const text = $('#save-banner-text');
  const btn = $('#btn-banner-action');
  text.innerHTML = '';
  text.append(t('repoDetected') + ' ');
  const code = document.createElement('span');
  code.className = 'mono';
  code.textContent = d.fullName;
  text.append(code);
  if (d.found) {
    const badge = document.createElement('span');
    badge.className = 'badge ok';
    badge.style.marginLeft = '6px';
    badge.textContent = t('alreadySaved');
    text.append(badge);
    btn.textContent = t('openIt');
    btn.onclick = () => {
      $('#omnibox').value = '';
      state.detected = null;
      renderSaveBanner();
      toggleOmniClear();
      state.q = '';
      runSearch();
      selectRepo(d.repo.id);
    };
  } else {
    btn.textContent = t('saveIt');
    btn.onclick = saveDetected;
    // Saving while a category is active files the repository under it.
    const cat = cats?.activeCategory();
    if (cat) {
      const into = document.createElement('span');
      into.className = 'badge ok';
      into.style.marginLeft = '6px';
      into.textContent = t('catSaveInto', { name: cat });
      text.append(into);
    }
  }
}

async function saveDetected() {
  const d = state.detected;
  if (!d?.valid) return;
  const btn = $('#btn-banner-action');
  btn.disabled = true;
  btn.textContent = t('savingIn');
  try {
    const cat = cats?.activeCategory();
    const result = await api('/api/repos', {
      method: 'POST',
      body: { url: `https://github.com/${d.fullName}`, ...(cat ? { tags: [cat] } : {}) },
    });
    const repoId = result.repo.id;
    toast(result.outcome === 'created' ? t('addCreated') : t('addAlready'));
    $('#omnibox').value = '';
    state.detected = null;
    renderSaveBanner();
    toggleOmniClear();
    closeOmniDropdown();
    if (state.tab !== 'library') switchTab('library');
    await loadFilters();
    await runSearch();
    selectRepo(repoId);
  } catch (err) {
    toast(err.retryable ? `${err.message} ${t('retryableHint')}` : err.message);
  } finally {
    btn.disabled = false;
    btn.textContent = t('saveIt');
  }
}

// ---------------------------------------------------------------------------
// Filter chips + popover
// ---------------------------------------------------------------------------

const FILTER_SELECTS = { status: '#filter-status', tag: '#filter-tag', language: '#filter-language', project: '#filter-project', archived: '#filter-archived' };

function isSidebarVisible() {
  return window.innerWidth >= 920 && !$('#app')?.classList.contains('sidebar-collapsed');
}

function renderChips() {
  const box = $('#chips');
  box.innerHTML = '';
  const sidebarVisible = isSidebarVisible();
  // Category (tag / uncategorized) is shown by the category bar; status is shown in sidebar when visible.
  const active = Object.entries(state.filters).filter(
    ([k, v]) => v && k !== 'tag' && k !== 'untagged' && !(sidebarVisible && k === 'status'),
  );
  const anyExtraFilter = Object.entries(state.filters).some(
    ([k, v]) => Boolean(v) && k !== 'tag' && k !== 'untagged',
  );
  box.classList.toggle('hidden', active.length === 0);
  $('#btn-filter').classList.toggle('active', anyExtraFilter);
  for (const [key, value] of active) {
    const chip = document.createElement('span');
    chip.className = 'chip';
    const label = key === 'status' ? t(`status_${value}`)
      : key === 'archived' ? (value === 'true' ? t('archivedYes') : t('archivedNo'))
        : value;
    chip.append(label + ' ');
    const x = document.createElement('button');
    x.type = 'button';
    x.textContent = '×';
    x.addEventListener('click', () => {
      state.filters[key] = '';
      $(FILTER_SELECTS[key]).value = '';
      renderChips();
      if (key === 'status') cats?.renderStatusList();
      runSearch();
    });
    chip.append(x);
    box.append(chip);
  }
}

function bindFilters() {
  $('#btn-filter').addEventListener('click', (e) => {
    e.stopPropagation();
    if (state.tab !== 'library') switchTab('library');
    $('#filter-popover').classList.toggle('hidden');
  });
  document.addEventListener('click', (e) => {
    if (!$('#filter-popover').classList.contains('hidden')
      && !e.target.closest('#filter-popover') && !e.target.closest('#btn-filter')) {
      $('#filter-popover').classList.add('hidden');
    }
  });
  for (const [key, sel] of Object.entries(FILTER_SELECTS)) {
    $(sel).addEventListener('change', (e) => {
      state.filters[key] = e.target.value;
      if (key === 'tag') state.filters.untagged = '';
      renderChips();
      cats?.renderBar();
      runSearch();
    });
  }
  $('#btn-clear-filters').addEventListener('click', () => {
    state.filters = { status: '', tag: '', language: '', project: '', archived: '', untagged: '' };
    for (const sel of Object.values(FILTER_SELECTS)) $(sel).value = '';
    renderChips();
    cats?.renderBar();
    runSearch();
  });
}

async function loadFilters() {
  try {
    const data = await api('/api/filters');
    state.libraryEmpty = data.total === 0;
    const fill = (sel, values, labelKey) => {
      const select = $(sel);
      const current = select.value;
      select.innerHTML = '';
      select.append(new Option(`${t(labelKey)}: ${t('archivedAny')}`, ''));
      for (const v of values) select.append(new Option(v, v));
      select.value = current;
    };
    fill('#filter-tag', data.tags, 'filterTag');
    fill('#filter-language', data.languages, 'filterLanguage');
    fill('#filter-project', data.projects, 'filterProject');
    fillStaticSelects();
    state.allTags = data.tags;
    // A category that no longer exists (renamed/deleted) falls back to All.
    if (state.filters.tag && !data.tags.includes(state.filters.tag)) state.filters.tag = '';
    $('#filter-tag').value = state.filters.tag;
    cats?.renderBar(data);
  } catch {
    state.libraryEmpty = false;
  }
}

// Category bar: switch the active category (named tag or uncategorized).
function setCategory({ tag = '', untagged = '' }) {
  $('#app').classList.remove('sidebar-drawer-open');
  if (state.tab !== 'library') switchTab('library');
  clearTimeout(searchDebounce);
  state.q = '';
  $('#omnibox').value = '';
  state.detected = null;
  renderSaveBanner();
  toggleOmniClear();
  closeOmniDropdown();
  cats?.clearSelection();
  if ($('#app').classList.contains('mode-expanded')) collapseApp();
  state.filters.tag = tag;
  state.filters.untagged = untagged;
  $('#filter-tag').value = tag;
  renderChips();
  cats?.renderBar();
  runSearch();
}

function clearExtraFilters() {
  for (const key of ['status', 'language', 'project', 'archived']) {
    state.filters[key] = '';
    const sel = $(FILTER_SELECTS[key]);
    if (sel) sel.value = '';
  }
  renderChips();
  cats?.renderStatusList();
  cats?.renderBar();
  runSearch();
}

function setStatus(status = '') {
  $('#app').classList.remove('sidebar-drawer-open');
  if (state.tab !== 'library') switchTab('library');
  state.filters.status = status;
  $('#filter-status').value = status;
  renderChips();
  cats?.renderStatusList();
  runSearch();
}

function listParams() {
  return buildListParams();
}

let cats = null;
function initCategories() {
  cats = mountCategories({
    api,
    toast,
    confirmDialog,
    state,
    listParams,
    listParamsFor: buildListParams,
    setCategory,
    setStatus,
    clearExtraFilters,
    refresh: async () => { await loadFilters(); await runSearch(); },
    rerenderResults: () => renderResults(),
    aiEnabled: () => state.categorize,
  });
}

// ---------------------------------------------------------------------------
// Detail panel
// ---------------------------------------------------------------------------

function fmtTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString(getLanguage() === 'zh-CN' ? 'zh-CN' : 'en');
}

function refreshBadge(repo) {
  if (repo.refreshStatus === 'not_found') return ['refresh_not_found', 'warn'];
  if (repo.refreshStatus === 'inaccessible') return ['refresh_inaccessible', 'warn'];
  if (repo.refreshStatus === 'error') return ['refresh_error', 'warn'];
  if (repo.stale) return ['stale', 'warn'];
  return null;
}

function badgeEl(text, kind = '') {
  const span = document.createElement('span');
  span.className = `badge ${kind}`.trim();
  span.textContent = text;
  return span;
}

function renderMarkdownInto(container, markdown, repo = null) {
  const fragment = DOMPurify.sanitize(marked.parse(markdown || '', { async: false }), { RETURN_DOM_FRAGMENT: true });
  if (repo) resolveReadmeResources(fragment, repo);
  container.replaceChildren(fragment);
}

function navigateAdjacentRepo(delta) {
  if (!state.items.length || state.selectedId == null) return;
  const idx = state.items.findIndex((i) => i.repo.id === state.selectedId);
  if (idx < 0) return;
  const target = state.items[idx + delta];
  if (!target) return;
  selectRepo(target.repo.id);
  document.querySelector(`#results-list .result-item[data-id="${target.repo.id}"]`)?.scrollIntoView({ block: 'nearest' });
}

function renderDetail(repo) {
  const pane = $('#detail-content');
  pane.innerHTML = '';

  const nav = document.createElement('div');
  nav.className = 'detail-nav';
  const back = document.createElement('button');
  back.className = 'detail-back';
  back.type = 'button';
  back.textContent = t('backToList');
  back.addEventListener('click', collapseApp);
  nav.append(back);

  const idx = state.items.findIndex((i) => i.repo.id === repo.id);
  const arrows = document.createElement('div');
  arrows.className = 'detail-nav-arrows';
  if (idx >= 0 && state.items.length > 1) {
    const pos = document.createElement('span');
    pos.className = 'detail-nav-pos';
    pos.textContent = `${idx + 1}/${state.items.length}`;
    arrows.append(pos);
  }
  const prevBtn = document.createElement('button');
  prevBtn.id = 'btn-detail-prev';
  prevBtn.type = 'button';
  prevBtn.className = 'icon-btn icon-btn-sm';
  prevBtn.title = t('detailPrev');
  prevBtn.setAttribute('aria-label', t('detailPrev'));
  prevBtn.disabled = idx <= 0;
  prevBtn.append(svgEl('0 0 16 16', 14, 'M10.22 3.22a.75.75 0 0 1 1.06 1.06L7.56 8l3.72 3.72a.75.75 0 1 1-1.06 1.06l-4.25-4.25a.75.75 0 0 1 0-1.06l4.25-4.25Z'));
  prevBtn.addEventListener('click', () => navigateAdjacentRepo(-1));

  const nextBtn = document.createElement('button');
  nextBtn.id = 'btn-detail-next';
  nextBtn.type = 'button';
  nextBtn.className = 'icon-btn icon-btn-sm';
  nextBtn.title = t('detailNext');
  nextBtn.setAttribute('aria-label', t('detailNext'));
  nextBtn.disabled = idx < 0 || idx >= state.items.length - 1;
  nextBtn.append(svgEl('0 0 16 16', 14, 'M5.78 3.22a.75.75 0 0 0-1.06 1.06L8.44 8l-3.72 3.72a.75.75 0 1 0 1.06 1.06l4.25-4.25a.75.75 0 0 0 0-1.06L5.78 3.22Z'));
  nextBtn.addEventListener('click', () => navigateAdjacentRepo(1));

  arrows.append(prevBtn, nextBtn);
  nav.append(arrows);
  pane.append(nav);

  const head = document.createElement('div');
  head.className = 'detail-head';
  const title = document.createElement('div');
  title.className = 'detail-title';
  const link = document.createElement('a');
  link.href = repo.htmlUrl;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.textContent = repo.fullName;
  title.append(link);
  head.append(title);
  if (repo.description) {
    const desc = document.createElement('div');
    desc.className = 'detail-desc';
    desc.textContent = repo.description;
    head.append(desc);
  }
  const badges = document.createElement('div');
  badges.className = 'result-badges';
  if (repo.archived) badges.append(badgeEl(t('archivedYes'), 'warn'));
  if (repo.starredUpstream) badges.append(badgeEl(t('starred'), 'ok'));
  else if (repo.seenInImport) badges.append(badgeEl(t('unstarred'), 'warn'));
  const rb = refreshBadge(repo);
  if (rb) badges.append(badgeEl(t(rb[0]), rb[1]));
  head.append(badges);

  const meta = document.createElement('dl');
  meta.className = 'meta-grid';
  for (const [k, v] of [
    [t('stars'), repo.stars ?? '—'],
    [t('license'), repo.licenseId ?? '—'],
    [t('branch'), repo.defaultBranch ?? '—'],
    [t('pushedAt'), fmtTime(repo.pushedAt)],
    [t('savedAt'), fmtTime(repo.createdAt)],
    [t('fetchedAt'), fmtTime(repo.fetchedAt)],
  ]) {
    const wrap = document.createElement('div');
    const dt = document.createElement('dt');
    dt.textContent = k;
    const dd = document.createElement('dd');
    dd.textContent = String(v);
    wrap.append(dt, dd);
    meta.append(wrap);
  }
  head.append(meta);
  if (repo.topics.length) {
    const topics = document.createElement('div');
    topics.className = 'result-badges';
    for (const topic of repo.topics) topics.append(badgeEl(topic));
    head.append(topics);
  }
  pane.append(head);

  const actions = document.createElement('div');
  actions.className = 'detail-actions';
  const openBtn = document.createElement('a');
  openBtn.className = 'btn';
  openBtn.textContent = t('openOnGithub');
  openBtn.href = repo.htmlUrl;
  openBtn.target = '_blank';
  openBtn.rel = 'noopener noreferrer';
  const copyUrlBtn = document.createElement('button');
  copyUrlBtn.type = 'button';
  copyUrlBtn.className = 'btn';
  copyUrlBtn.textContent = t('copyUrl');
  copyUrlBtn.addEventListener('click', () => {
    copyText(repo.htmlUrl).then((ok) => toast(ok ? t('copiedUrl') : t('errorGeneric')));
  });
  const copyCloneBtn = document.createElement('button');
  copyCloneBtn.type = 'button';
  copyCloneBtn.className = 'btn';
  copyCloneBtn.textContent = t('copyClone');
  copyCloneBtn.addEventListener('click', () => {
    copyText(`git clone ${repo.htmlUrl}.git`).then((ok) => toast(ok ? t('copiedClone') : t('errorGeneric')));
  });
  const refreshBtn = document.createElement('button');
  refreshBtn.type = 'button';
  refreshBtn.className = 'btn';
  refreshBtn.textContent = t('refresh');
  refreshBtn.addEventListener('click', () => refreshRepo(repo.id));
  const deleteBtn = document.createElement('button');
  deleteBtn.type = 'button';
  deleteBtn.className = 'btn btn-danger';
  deleteBtn.textContent = t('delete');
  deleteBtn.addEventListener('click', () => removeRepo(repo.id));
  actions.append(openBtn, copyUrlBtn, copyCloneBtn, refreshBtn, deleteBtn);
  pane.append(actions);

  // Annotation form
  const form = document.createElement('div');
  form.className = 'annotation-form';
  form.innerHTML = `
    <label class="field"><span></span><input id="d-reason" type="text" maxlength="2000"></label>
    <label class="field"><span></span><textarea id="d-notes" maxlength="100000"></textarea></label>
    <label class="field"><span></span><input id="d-tags" type="text"><small class="hint"></small></label>
    <label class="field"><span></span><input id="d-projects" type="text"><small class="hint"></small></label>
    <label class="field"><span></span><select id="d-status" class="select"></select></label>
    <div class="modal-actions"><button id="d-save" class="btn btn-primary" type="button"></button></div>`;
  const [reasonLabel, notesLabel, tagsLabel, projectsLabel, statusLabel] = form.querySelectorAll('.field > span');
  reasonLabel.textContent = t('detailReason');
  notesLabel.textContent = t('detailNotes');
  tagsLabel.textContent = t('detailTags');
  projectsLabel.textContent = t('detailProjects');
  statusLabel.textContent = t('filterStatus');
  form.querySelectorAll('.hint').forEach((h) => { h.textContent = t('commaSeparated'); });
  form.querySelector('#d-reason').value = repo.annotation.reason;
  form.querySelector('#d-reason').placeholder = t('detailReasonPlaceholder');
  form.querySelector('#d-notes').value = repo.annotation.notes;
  form.querySelector('#d-notes').placeholder = t('detailNotesPlaceholder');
  form.querySelector('#d-tags').value = repo.annotation.tags.join(', ');
  // Quick-pick existing categories: click toggles & persists immediately without wiping edits.
  if (state.allTags?.length) {
    const tagsInput = form.querySelector('#d-tags');
    const picks = document.createElement('div');
    picks.className = 'cat-picks';
    picks.style.marginTop = '4px';
    const syncPicks = () => {
      const current = splitCsv(tagsInput.value);
      picks.querySelectorAll('.cat-chip').forEach((b) => b.classList.toggle('active', current.includes(b.dataset.tag)));
    };
    for (const tag of state.allTags) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'cat-chip';
      b.dataset.tag = tag;
      b.textContent = tag;
      b.addEventListener('click', async () => {
        const prevValue = tagsInput.value;
        const current = splitCsv(prevValue);
        const next = current.includes(tag) ? current.filter((x) => x !== tag) : [...current, tag];
        tagsInput.value = next.join(', ');
        syncPicks();
        try {
          const { annotation } = await api(`/api/repos/${repo.id}/annotation`, {
            method: 'PATCH',
            body: { tags: next },
          });
          repo.annotation.tags = annotation.tags;
          if (state.selectedRepo?.id === repo.id) state.selectedRepo.annotation.tags = annotation.tags;
          loadFilters().then(() => runSearch());
        } catch (err) {
          tagsInput.value = prevValue;
          syncPicks();
          toast(err.retryable ? `${err.message} ${t('retryableHint')}` : err.message);
        }
      });
      picks.append(b);
    }
    tagsInput.addEventListener('input', syncPicks);
    tagsInput.closest('.field').append(picks);
    syncPicks();
  }
  form.querySelector('#d-projects').value = repo.annotation.projects.join(', ');
  const statusSelect = form.querySelector('#d-status');
  for (const s of STATUS_KEYS) statusSelect.append(new Option(t(`status_${s}`), s));
  statusSelect.value = repo.annotation.status;
  statusSelect.addEventListener('change', async () => {
    const prevStatus = repo.annotation.status;
    const nextStatus = statusSelect.value;
    try {
      const { annotation } = await api(`/api/repos/${repo.id}/annotation`, {
        method: 'PATCH',
        body: { status: nextStatus },
      });
      repo.annotation.status = annotation.status;
      if (state.selectedRepo?.id === repo.id) state.selectedRepo.annotation.status = annotation.status;
      loadFilters().then(() => runSearch());
    } catch (err) {
      statusSelect.value = prevStatus;
      toast(err.retryable ? `${err.message} ${t('retryableHint')}` : err.message);
    }
  });
  const saveBtn = form.querySelector('#d-save');
  saveBtn.textContent = t('saveAnnotation');
  saveBtn.addEventListener('click', () => saveAnnotation(repo.id));
  pane.append(form);

  // AI summary (never overwrites the user's own fields; stored separately)
  const aiBox = document.createElement('div');
  aiBox.className = 'ai-summary';
  const aiHead = document.createElement('h3');
  aiHead.append(badgeEl('AI', 'ai'), document.createTextNode(' ' + t('aiSummary')));
  const aiBtn = document.createElement('button');
  aiBtn.className = 'btn btn-link';
  aiBtn.type = 'button';
  const existing = repo.generated?.summary;
  aiBtn.textContent = existing ? t('aiRegenerate') : t('aiGenerate');
  aiBtn.addEventListener('click', () => generateSummary(repo.id, aiBtn));
  aiHead.append(aiBtn);
  aiBox.append(aiHead);
  const aiBody = document.createElement('div');
  aiBody.className = 'ai-body';
  if (existing) {
    renderMarkdownInto(aiBody, existing.content);
    const meta2 = document.createElement('p');
    meta2.className = 'hint';
    meta2.textContent = `${existing.model} · ${fmtTime(existing.createdAt)} · ${t('aiDisclaimer')}`;
    aiBox.append(aiBody, meta2);
  } else {
    const hint = document.createElement('p');
    hint.className = 'hint';
    hint.textContent = t('aiDisclaimer');
    aiBox.append(hint);
  }
  pane.append(aiBox);

  if (state.discover) {
    const recBox = document.createElement('div');
    recBox.className = 'ai-summary recommendations hidden';
    pane.append(recBox);
    loadRecommendations(repo.id, recBox);
  }

  // README
  const readmeSection = document.createElement('div');
  readmeSection.className = 'readme-render';
  const readmeTitle = document.createElement('h2');
  readmeTitle.textContent = t('readme');
  readmeSection.append(readmeTitle);
  if (repo.hasReadme && repo.readme) {
    const rendered = document.createElement('div');
    renderMarkdownInto(rendered, repo.readme, repo);
    readmeSection.append(rendered);
    if (repo.readmeTruncated) {
      const trunc = document.createElement('p');
      trunc.className = 'hint';
      trunc.textContent = t('readmeTruncated');
      readmeSection.append(trunc);
    }
  } else {
    const note = document.createElement('p');
    note.className = 'hint';
    note.textContent = t('noReadme');
    readmeSection.append(note);
  }
  pane.append(readmeSection);
}

// "Recommended for <project>": discovery rationale, AI-generated and kept
// apart from the owner's reason and notes.
async function loadRecommendations(id, box) {
  let recs;
  try {
    ({ recommendations: recs } = await api(`/api/repos/${id}/recommendations`));
  } catch {
    return;
  }
  if (state.selectedRepo?.id !== id || !recs?.length) return;
  for (const rec of recs) {
    const head = document.createElement('h3');
    head.append(badgeEl('AI', 'ai'), document.createTextNode(' ' + t('recommendedFor', { project: rec.projectName || '' })));
    box.append(head);
    if (rec.matchedNeed) {
      const need = document.createElement('p');
      need.className = 'ai-body';
      need.textContent = `${t('matchedNeed')}: ${rec.matchedNeed}`;
      box.append(need);
    }
    const reason = document.createElement('p');
    reason.className = 'ai-body';
    reason.textContent = rec.reason || '';
    box.append(reason);
    const meta = document.createElement('p');
    meta.className = 'hint';
    meta.textContent = [rec.score != null ? t('score', { n: rec.score }) : null,
      rec.cost ? t(`cost_${rec.cost}`) : null, rec.model, fmtTime(rec.proposedAt)].filter(Boolean).join(' · ');
    box.append(meta);
  }
  box.classList.remove('hidden');
}

async function generateSummary(id, btn) {
  btn.disabled = true;
  btn.textContent = t('aiWorking');
  try {
    const { summary } = await api(`/api/repos/${id}/summarize`, {
      method: 'POST',
      body: { lang: getLanguage() === 'zh-CN' ? 'zh' : 'en' },
    });
    if (state.selectedRepo?.id === id) {
      state.selectedRepo.generated = { summary };
      renderDetail(state.selectedRepo);
    }
    toast(t('aiSummary') + ' ✓');
  } catch (err) {
    if (err.code === 'ai_not_configured') {
      toast(t('aiNotConfigured'));
      $('#btn-settings').click();
    } else {
      toast(err.retryable ? `${err.message} ${t('retryableHint')}` : err.message);
    }
  } finally {
    btn.disabled = false;
    btn.textContent = state.selectedRepo?.generated?.summary ? t('aiRegenerate') : t('aiGenerate');
  }
}

async function selectRepo(id) {
  state.selectedId = id;
  expandApp();
  document.querySelectorAll('.result-item').forEach((el) => el.classList.toggle('active', Number(el.dataset.id) === id));
  try {
    const { repo } = await api(`/api/repos/${id}`);
    state.selectedRepo = repo;
    recordRecent(repo);
    renderDetail(repo);
  } catch (err) {
    toast(err.message);
  }
}

function splitCsv(text) {
  return text.split(/[,，]/).map((s) => s.trim()).filter(Boolean);
}

async function saveAnnotation(id) {
  try {
    await api(`/api/repos/${id}/annotation`, {
      method: 'PATCH',
      body: {
        reason: $('#d-reason').value.trim(),
        notes: $('#d-notes').value,
        tags: splitCsv($('#d-tags').value),
        projects: splitCsv($('#d-projects').value),
        status: $('#d-status').value,
      },
    });
    toast(t('toastSaved'));
    await loadFilters();
    await runSearch();
    await selectRepo(id);
  } catch (err) {
    toast(err.retryable ? `${err.message} ${t('retryableHint')}` : err.message);
  }
}

async function refreshRepo(id) {
  try {
    const { repo } = await api(`/api/repos/${id}/refresh`, { method: 'POST' });
    toast(t('toastRefreshed'));
    const summary = state.selectedRepo?.generated?.summary;
    if (summary) repo.generated = { summary };
    state.selectedRepo = repo;
    recordRecent(repo);
    renderDetail(repo);
    runSearch();
  } catch (err) {
    toast(err.retryable ? `${err.message} ${t('retryableHint')}` : err.message);
  }
}

async function removeRepo(id) {
  const ok = await confirmDialog({ title: t('deleteConfirmTitle'), message: t('deleteConfirm') });
  if (!ok) return;
  try {
    await api(`/api/repos/${id}`, { method: 'DELETE' });
    removeRecent(id);
    toast(t('toastDeleted'));
    collapseApp();
    await loadFilters();
    await runSearch();
  } catch (err) {
    toast(err.message);
  }
}

// ---------------------------------------------------------------------------
// Import modal (stars + Chrome bookmarks)
// ---------------------------------------------------------------------------

function renderJob(job) {
  $('#import-progress').classList.remove('hidden');
  const statusEl = $('#import-status');
  statusEl.className = 'form-message';
  statusEl.textContent = t('importProgress', job);
  if (job.status === 'done') {
    statusEl.textContent += ` ${t('importDone')}`;
    statusEl.classList.add('ok');
  } else if (job.status === 'failed') {
    statusEl.textContent += ` ${t('importFailed', { error: job.error || '' })}`;
    statusEl.classList.add('err');
  } else if (job.status === 'cancelled') {
    statusEl.textContent += ` ${t('importCancelled')}`;
  }
  $('#btn-import-start').classList.toggle('hidden', job.status === 'running');
  $('#btn-import-cancel').classList.toggle('hidden', job.status !== 'running');
  $('#btn-import-resume').classList.toggle('hidden', !(job.status === 'failed' || job.status === 'cancelled') || job.type !== 'stars');
  const failures = $('#import-failures');
  failures.innerHTML = '';
  for (const f of (job.failures || []).slice(-8)) {
    const li = document.createElement('li');
    li.textContent = `${f.subject}: ${f.code}`;
    failures.append(li);
  }
}

async function pollJob(id) {
  clearInterval(state.jobTimer);
  state.activeJobId = id;
  state.jobTimer = setInterval(async () => {
    try {
      const { job } = await api(`/api/jobs/${id}`);
      renderJob(job);
      if (job.status !== 'running') {
        clearInterval(state.jobTimer);
        state.activeJobId = null;
        await loadFilters();
        await runSearch();
      }
    } catch {
      clearInterval(state.jobTimer);
    }
  }, 800);
}

function bindImportModal() {
  const dialog = $('#modal-import');
  $('#btn-import').addEventListener('click', () => {
    if ($('#app').classList.contains('mode-bar')) exitBarMode({ focusOmni: false });
    $('#import-progress').classList.add('hidden');
    $('#btn-import-start').classList.remove('hidden');
    $('#btn-import-cancel').classList.add('hidden');
    $('#btn-import-resume').classList.add('hidden');
    dialog.showModal();
  });
  $('#form-import').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const { job } = await api('/api/jobs/import-stars', {
        method: 'POST',
        body: { username: $('#import-username').value.trim(), includeReadme: $('#import-readme').checked },
      });
      renderJob(job);
      pollJob(job.id);
    } catch (err) {
      $('#import-progress').classList.remove('hidden');
      const statusEl = $('#import-status');
      statusEl.className = 'form-message err';
      statusEl.textContent = err.message;
    }
  });
  $('#btn-import-bookmarks').addEventListener('click', async () => {
    try {
      const { job } = await api('/api/import/chrome-bookmarks', { method: 'POST', body: {} });
      renderJob(job);
      pollJob(job.id);
    } catch (err) {
      $('#import-progress').classList.remove('hidden');
      const statusEl = $('#import-status');
      statusEl.className = 'form-message err';
      statusEl.textContent = err.message;
    }
  });
  $('#btn-import-cancel').addEventListener('click', async () => {
    if (state.activeJobId) await api(`/api/jobs/${state.activeJobId}/cancel`, { method: 'POST' }).catch(() => {});
  });
  $('#btn-import-resume').addEventListener('click', async () => {
    if (!state.activeJobId) return;
    const { job } = await api(`/api/jobs/${state.activeJobId}/resume`, { method: 'POST' }).catch(() => ({ job: null }));
    if (job) {
      renderJob(job);
      pollJob(job.id);
    }
  });
}

// ---------------------------------------------------------------------------
// Settings modal
// ---------------------------------------------------------------------------

function bindSettingsModal() {
  const dialog = $('#modal-settings');
  $('#btn-settings').addEventListener('click', async () => {
    if ($('#app').classList.contains('mode-bar')) exitBarMode({ focusOmni: false });
    try {
      const data = await api('/api/settings');
      $('#settings-version').textContent = data.version;
      $('#settings-datadir').textContent = data.dataDir;
      $('#settings-token').textContent = data.pairingToken;
      $('#settings-gh-state').textContent = data.githubTokenSet ? t('settingsGithubTokenSet') : t('settingsGithubTokenUnset');
      $('#settings-ds-state').textContent = data.deepseekKeySet ? t('settingsDeepseekSet') : t('settingsDeepseekUnset');
      $('#settings-gh-token').value = '';
      $('#settings-ds-key').value = '';
      dialog.showModal();
    } catch (err) {
      toast(err.message);
    }
  });
  $('#btn-copy-token').addEventListener('click', async () => {
    await navigator.clipboard.writeText($('#settings-token').textContent).catch(() => {});
    $('#btn-copy-token').textContent = t('copied');
    setTimeout(() => { $('#btn-copy-token').textContent = t('copy'); }, 1500);
  });
  const bindKey = (inputSel, saveSel, clearSel, stateSel, path, setKey) => {
    $(saveSel).addEventListener('click', async () => {
      try {
        await api(path, { method: 'PUT', body: { token: $(inputSel).value } });
        $(stateSel).textContent = t(setKey);
        $(inputSel).value = '';
      } catch (err) {
        toast(err.message);
      }
    });
    $(clearSel).addEventListener('click', async () => {
      await api(path, { method: 'DELETE' }).catch(() => {});
      $(stateSel).textContent = t(setKey === 'settingsGithubTokenSet' ? 'settingsGithubTokenUnset' : 'settingsDeepseekUnset');
    });
  };
  bindKey('#settings-gh-token', '#btn-save-gh-token', '#btn-clear-gh-token', '#settings-gh-state', '/api/settings/github-token', 'settingsGithubTokenSet');
  bindKey('#settings-ds-key', '#btn-save-ds-key', '#btn-clear-ds-key', '#settings-ds-state', '/api/settings/deepseek-key', 'settingsDeepseekSet');

  $('#btn-export').addEventListener('click', async () => {
    try {
      const res = await fetch('/api/export', { headers: { 'x-reposhelf-token': TOKEN } });
      const blob = await res.blob();
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = (res.headers.get('content-disposition') || '').match(/filename="([^"]+)"/)?.[1] || 'repo-shelf-export.json';
      a.click();
      URL.revokeObjectURL(a.href);
    } catch {
      toast(t('errorGeneric'));
    }
  });
  $('#btn-restore').addEventListener('click', () => $('#restore-file').click());
  $('#restore-file').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const text = await file.text();
      const res = await fetch(`/api/restore?mode=${$('#restore-mode').value}`, {
        method: 'POST',
        headers: { 'x-reposhelf-token': TOKEN, 'content-type': 'application/json' },
        body: text,
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new ApiError(res.status, json);
      $('#restore-result').textContent = t('restoreResult', json.data);
      await loadFilters();
      await runSearch();
    } catch (err) {
      $('#restore-result').textContent = err.message;
    } finally {
      e.target.value = '';
    }
  });
  $('#btn-refresh-all').addEventListener('click', async () => {
    const button = $('#btn-refresh-all');
    const status = $('#refresh-all-state');
    button.disabled = true;
    try {
      let { job } = await api('/api/jobs/refresh-all', { method: 'POST' });
      status.textContent = t('refreshAllStarted');
      while (job.status === 'running') {
        await new Promise((resolve) => setTimeout(resolve, 800));
        ({ job } = await api(`/api/jobs/${job.id}`));
        status.textContent = t('refreshAllProgress', job);
      }
      status.textContent = t('refreshAllFinished', job);
      if (job.error) status.textContent += ` ${job.error}`;
      if (job.failures?.length) {
        status.textContent += ` ${job.failures.slice(-3).map((f) => `${f.subject}: ${f.code}`).join('; ')}`;
      }
      await loadFilters();
      await runSearch();
      if (state.selectedRepo) {
        const { repo } = await api(`/api/repos/${state.selectedRepo.id}`);
        state.selectedRepo = repo;
        renderDetail(repo);
      }
    } catch (err) {
      status.textContent = err.message;
      toast(err.message);
    } finally {
      button.disabled = false;
    }
  });
}

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------

function bindModals() {
  document.querySelectorAll('[data-close]').forEach((btn) => {
    btn.addEventListener('click', () => btn.closest('dialog').close());
  });
}

function enterBarMode({ notifyHost = true } = {}) {
  const app = $('#app');
  closeOmniDropdown();
  $('#filter-popover')?.classList.add('hidden');
  cats?.closeMenus();
  app.classList.remove('sidebar-drawer-open');
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  app.classList.add('mode-bar');
  if (notifyHost) hostNotify({ type: 'bar', active: true });
}

let suppressAutoRecent = false;

function exitBarMode({ notifyHost = true, focusOmni = false } = {}) {
  const app = $('#app');
  const wasBar = app.classList.contains('mode-bar');
  app.classList.remove('mode-bar');
  if (notifyHost && wasBar) hostNotify({ type: 'bar', active: false });
  if (focusOmni) {
    requestAnimationFrame(() => {
      const omniInput = $('#omnibox');
      if (omniInput) {
        if (document.activeElement !== omniInput) suppressAutoRecent = true;
        omniInput.focus();
        omniInput.select();
      }
    });
  }
}

function isTyping(target) {
  return target instanceof HTMLElement
    && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));
}

function init() {
  const app = $('#app');
  app.dataset.tab = 'library';
  const sidebarCollapsed = localStorage.getItem(SIDEBAR_KEY) === 'collapsed';
  app.classList.toggle('sidebar-collapsed', sidebarCollapsed);
  const sidebarToggle = $('#btn-sidebar-toggle');
  if (sidebarToggle) {
    sidebarToggle.setAttribute('aria-expanded', String(!sidebarCollapsed));
    sidebarToggle.addEventListener('click', () => {
      if (window.innerWidth < 920) {
        const open = app.classList.toggle('sidebar-drawer-open');
        sidebarToggle.setAttribute('aria-expanded', String(open));
      } else {
        const collapsed = app.classList.toggle('sidebar-collapsed');
        localStorage.setItem(SIDEBAR_KEY, collapsed ? 'collapsed' : 'open');
        sidebarToggle.setAttribute('aria-expanded', String(!collapsed));
      }
      renderChips();
      requestAnimationFrame(() => cats?.updateStripScrollButtons?.());
    });
  }
  let lastSidebarVisible = isSidebarVisible();
  window.addEventListener('resize', () => {
    const visible = isSidebarVisible();
    if (visible !== lastSidebarVisible) {
      lastSidebarVisible = visible;
      renderChips();
    }
  });
  const resultsScroll = $('.results-scroll');
  if (resultsScroll) {
    resultsScroll.addEventListener('scroll', () => {
      $('#results-pane')?.classList.toggle('is-scrolled', resultsScroll.scrollTop > 2);
    }, { passive: true });
  }

  $('#btn-bar-expand')?.addEventListener('click', () => exitBarMode({ focusOmni: false }));

  document.addEventListener('click', (e) => {
    if (app.classList.contains('sidebar-drawer-open')
      && !e.target.closest('#sidebar') && !e.target.closest('#btn-sidebar-toggle')) {
      app.classList.remove('sidebar-drawer-open');
    }
    if (omni.open && !e.target.closest('.omni-wrap')) {
      closeOmniDropdown();
    }
  });

  window.chrome?.webview?.addEventListener('message', (e) => {
    const msg = e.data;
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'bar') {
      if (msg.active) enterBarMode({ notifyHost: false });
      else exitBarMode({ notifyHost: false, focusOmni: Boolean(msg.focusOmni) });
    } else if (msg.type === 'focus-omni') {
      exitBarMode({ notifyHost: false, focusOmni: false });
      const omniInput = $('#omnibox');
      if (omniInput) {
        if (document.activeElement !== omniInput) suppressAutoRecent = true;
        omniInput.focus();
        omniInput.select();
      }
    }
  });

  setLanguage(detectLanguage());
  applyI18n();
  $('#lang-switch').addEventListener('change', async (e) => {
    setLanguage(e.target.value);
    applyI18n();
    renderChips();
    cats?.renderBar();
    renderResults();
    if (omni.open) renderOmniDropdown();
    if (state.selectedRepo) renderDetail(state.selectedRepo);
    feed?.rerender();
    projects?.rerender();
  });
  $('#sort-select')?.addEventListener('change', (e) => {
    state.sort = e.target.value;
    localStorage.setItem(SORT_KEY, state.sort);
    runSearch();
  });
  const omniInput = $('#omnibox');
  omniInput.addEventListener('input', onOmniboxInput);
  omniInput.addEventListener('focus', () => {
    if (app.classList.contains('mode-bar')) exitBarMode({ focusOmni: false });
    if (suppressAutoRecent && !omniInput.value.trim()) {
      suppressAutoRecent = false;
      return;
    }
    suppressAutoRecent = false;
    if (omniInput.value.trim()) {
      if (state.detected?.valid) {
        omni.mode = 'url';
        renderOmniDropdown();
        openOmniDropdown();
      } else {
        queryOmniDropdown(omniInput.value.trim());
      }
    } else {
      showRecentDropdown();
    }
  });
  omniInput.addEventListener('click', () => {
    if (app.classList.contains('mode-bar')) exitBarMode({ focusOmni: false });
    if (!omni.open) {
      if (omniInput.value.trim()) queryOmniDropdown(omniInput.value.trim());
      else showRecentDropdown();
    }
  });
  $('#omni-dropdown')?.addEventListener('mousedown', (e) => {
    e.preventDefault();
  });
  $('#btn-omni-clear')?.addEventListener('click', () => {
    clearOmnibox();
    omniInput.focus();
    showRecentDropdown();
  });
  omniInput.addEventListener('keydown', async (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!omni.open) {
        if (omniInput.value.trim()) queryOmniDropdown(omniInput.value.trim());
        else showRecentDropdown();
      } else {
        setOmniActive(omni.activeIndex + 1);
      }
      return;
    }
    if (e.key === 'ArrowUp') {
      if (omni.open && omni.items.length) {
        e.preventDefault();
        setOmniActive(omni.activeIndex <= 0 ? omni.items.length - 1 : omni.activeIndex - 1);
      }
      return;
    }
    if (e.key === 'Enter') {
      if (state.detected?.valid) {
        e.preventDefault();
        closeOmniDropdown();
        $('#btn-banner-action').click();
        return;
      }
      if (e.shiftKey) {
        e.preventDefault();
        viewAllInList();
        return;
      }
      const text = omniInput.value.trim();
      if (text && (omni.mode !== 'search' || omni.query !== text)) {
        e.preventDefault();
        clearTimeout(searchDebounce);
        state.q = text;
        if (!hasCategoryFilter()) omni.scope = 'all';
        await queryOmniDropdown(text);
        if (state.tab === 'library') runSearch();
        if (omni.items.length > 0) openRepoFromOmni(omni.items[0].repo.id);
        return;
      }
      if (omni.open && omni.items.length > 0) {
        e.preventDefault();
        const idx = omni.activeIndex >= 0 ? omni.activeIndex : 0;
        openRepoFromOmni(omni.items[idx].repo.id);
        return;
      }
      return;
    }
    if (e.key === 'Tab') {
      closeOmniDropdown();
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (document.querySelector('dialog[open]')) return; // dialogs close natively
      if (cats?.closeMenus()) return;
      if (!$('#filter-popover').classList.contains('hidden')) {
        $('#filter-popover').classList.add('hidden');
        return;
      }
      if (app.classList.contains('sidebar-drawer-open')) {
        app.classList.remove('sidebar-drawer-open');
        return;
      }
      if (omni.open) {
        closeOmniDropdown();
        if (document.activeElement === omniInput && !omniInput.value) omniInput.blur();
        return;
      }
      if (isTyping(e.target) && e.target !== omniInput) {
        e.target.blur();
        return;
      }
      if (cats?.selecting && state.tab === 'library') {
        cats.exitSelecting();
        return;
      }
      if (omniInput.value) {
        clearOmnibox();
        return;
      }
      if (document.activeElement === omniInput) {
        omniInput.blur();
        return;
      }
      if (state.tab === 'library' && app.classList.contains('mode-expanded')) {
        collapseApp();
        return;
      }
      if (!app.classList.contains('mode-bar')) {
        enterBarMode();
        return;
      }
      hostNotify({ type: 'hide' });
      return;
    }

    if (document.querySelector('dialog[open]')) return;

    if ((!$('#copy-format-menu')?.classList.contains('hidden')
        || (e.target instanceof HTMLElement && e.target.closest('.menu-popover')))
      && ['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'j', 'k'].includes(e.key)) {
      return;
    }

    const modOnly = (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey;
    if ((e.key === '/' && !isTyping(e.target) && !e.ctrlKey && !e.altKey && !e.metaKey)
      || (modOnly && e.key.toLowerCase() === 'k')) {
      e.preventDefault();
      if (app.classList.contains('mode-bar')) exitBarMode({ focusOmni: false });
      omniInput.focus();
      omniInput.select();
      return;
    }

    if (app.classList.contains('mode-bar') && !isTyping(e.target) && !e.ctrlKey && !e.altKey && !e.metaKey) {
      if (e.key === 'Enter') {
        e.preventDefault();
        exitBarMode({ focusOmni: true });
        return;
      }
      if (e.key.length === 1) {
        exitBarMode({ focusOmni: false });
        omniInput.focus();
        return;
      }
    }

    if (state.tab !== 'library') return;

    if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && state.selectedId != null) {
      if (e.key === 'ArrowUp') { e.preventDefault(); navigateAdjacentRepo(-1); return; }
      if (e.key === 'ArrowDown') { e.preventDefault(); navigateAdjacentRepo(1); return; }
    }

    if ((e.ctrlKey || e.metaKey) && e.shiftKey && !e.altKey && e.key.toLowerCase() === 'c') {
      if (!isTyping(e.target) && !window.getSelection()?.toString()) {
        e.preventDefault();
        cats?.copyCurrent();
      }
      return;
    }

    if (isTyping(e.target) || e.ctrlKey || e.altKey || e.metaKey) return;

    if (e.key === 'ArrowDown' || e.key === 'j') {
      e.preventDefault();
      if (!state.items.length) return;
      const idx = state.items.findIndex((i) => i.repo.id === state.selectedId);
      const nextIdx = idx < 0 ? 0 : Math.min(state.items.length - 1, idx + 1);
      const next = state.items[nextIdx];
      if (next) {
        if (next.repo.id !== state.selectedId) selectRepo(next.repo.id);
        document.querySelector(`#results-list .result-item[data-id="${next.repo.id}"]`)?.scrollIntoView({ block: 'nearest' });
      }
      return;
    }

    if (e.key === 'ArrowUp' || e.key === 'k') {
      e.preventDefault();
      if (!state.items.length) return;
      const idx = state.items.findIndex((i) => i.repo.id === state.selectedId);
      const prevIdx = idx < 0 ? 0 : Math.max(0, idx - 1);
      const prev = state.items[prevIdx];
      if (prev) {
        if (prev.repo.id !== state.selectedId) selectRepo(prev.repo.id);
        document.querySelector(`#results-list .result-item[data-id="${prev.repo.id}"]`)?.scrollIntoView({ block: 'nearest' });
      }
      return;
    }

    if (e.key === 'Enter') {
      if (e.target instanceof HTMLElement && e.target.closest('button, a, select, input, textarea')) return;
      const targetId = state.selectedId ?? state.items[0]?.repo.id;
      if (targetId != null) {
        e.preventDefault();
        selectRepo(targetId);
      }
      return;
    }

    if (e.key === 'c' && state.selectedRepo) {
      e.preventDefault();
      copyText(state.selectedRepo.htmlUrl).then((ok) => toast(ok ? t('copiedUrl') : t('errorGeneric')));
      return;
    }

    if (e.key === 'o' && state.selectedRepo) {
      e.preventDefault();
      window.open(state.selectedRepo.htmlUrl, '_blank', 'noopener,noreferrer');
    }
  });
  $('#btn-theme').addEventListener('click', () => {
    applyTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
  });
  $('#btn-more').addEventListener('click', () => {
    state.offset += state.pageSize;
    runSearch({ append: true });
  });
  bindFilters();
  initCategories();
  bindModals();
  bindImportModal();
  bindSettingsModal();
  const initialData = loadFilters().then(() => runSearch()).catch(() => {});
  // Pick up background refreshes without disturbing edits in the detail pane.
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) runSearch();
  });
  setInterval(() => {
    if (!document.hidden && state.tab === 'library' && !document.querySelector('dialog[open]')) runSearch();
  }, 60_000);
  const initialSettings = api('/api/settings')
    .then((data) => {
      state.discover = data?.features?.discover === true;
      state.categorize = data?.features?.categorize === true;
    })
    .catch(() => { state.discover = false; })
    .then(() => {
      if (state.discover) initDiscovery();
      switchTab('library');
    });
  Promise.allSettled([initialData, initialSettings]).then(() => {
    hostNotify({ type: 'ready', theme: document.documentElement.dataset.theme });
  });
}

init();
