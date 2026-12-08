// Categories for the Library tab: a category bar with counts (tags are the
// categories), one-click "copy this group's links", multi-select with bulk
// add/remove, a category manager (rename/delete) and optional AI suggestions
// (desktop only) that the owner reviews before anything is written.

import { t, extendStrings, getLanguage } from '/i18n.js';

extendStrings('en', {
  catAll: 'All',
  catUncategorized: 'Uncategorized',
  catManage: 'Organize',
  catManageTitle: 'Organize categories',
  catCopyLinks: 'Copy links',
  catCopyLinksTitle: 'Copy the links of every repository in the current view',
  catCopySelected: 'Copy {count} selected',
  catCopySelectedShort: 'Copy {count} sel.',
  catCopyAllCount: 'Copy all {count} links',
  catCopyShortCount: 'Copy {count}',
  catCopiedShort: 'Copied {count}',
  catCopiedScoped: 'Copied {count} links from “{name}”',
  catCopyOtherFormat: 'Copy format',
  catCopiedAs: 'Copied {count} as {format}',
  catHeaderCount: '{count}',
  catClearFilter: 'Clear category',
  catFilterScope: 'Showing {shown} of {total}',
  catShowAllInCat: 'Show all',
  catPin: 'Pin category',
  catUnpin: 'Unpin category',
  catFilterPlaceholder: 'Filter categories…',
  catFilterBy: 'Filter by “{name}”',
  catCopyFormat: 'Link format',
  catFormat_urls: 'URLs, one per line',
  catFormat_markdown: 'Markdown list',
  catFormat_named: 'Name + URL',
  catSelect: 'Select',
  catSelectTitle: 'Select several repositories to copy or categorize them together',
  catSelected: '{count} selected',
  catSelectAll: 'Select all {count}',
  catSelectNone: 'Clear',
  catAddTo: 'Add to category…',
  catRemoveFrom: 'Remove from “{name}”',
  catDone: 'Done',
  catCopied: 'Copied {count} links',
  catNothingToCopy: 'Nothing to copy',
  catAssignTitle: 'Add {count} repositories to a category',
  catAssignLabel: 'Category name (existing or new)',
  catAssignPlaceholder: 'e.g. Frontend & Visual',
  catAssignConfirm: 'Add',
  catAssigned: 'Added {count} repositories to “{name}”',
  catRemoved: 'Removed {count} repositories from “{name}”',
  catSaveInto: 'into “{name}”',
  catEmpty: 'No categories yet. Select repositories and “Add to category…”, or let AI suggest some.',
  catRename: 'Rename',
  catDelete: 'Delete',
  catSave: 'Save',
  catDeleteConfirmTitle: 'Delete category?',
  catDeleteConfirm: '“{name}” will be removed from {count} repositories. The repositories stay in your library.',
  catRenamed: 'Updated {count} repositories',
  catQuickPick: 'Pick:',
  catAiTitle: 'AI suggestions',
  catAiHelp: 'Suggest categories for the {count} uncategorized repositories. Only name, description, topics and language are sent to DeepSeek. Nothing is saved until you apply.',
  catAiRun: 'Suggest categories',
  catAiWorking: 'Asking DeepSeek… (about 20–60 s)',
  catAiNone: 'Every repository already has a category.',
  catAiApply: 'Apply selected',
  catAiApplied: 'Categorized {count} repositories',
  catAiEmptyResult: 'No suggestions returned. Try again.',
  catAiGroupHint: 'Edit a group name to rename it before applying.',
});

extendStrings('zh-CN', {
  catAll: '全部',
  catUncategorized: '未分类',
  catManage: '整理分类',
  catManageTitle: '整理分类',
  catCopyLinks: '复制链接',
  catCopyLinksTitle: '复制当前视图中所有项目的链接',
  catCopySelected: '复制已选 {count} 条链接',
  catCopySelectedShort: '复制已选 {count}',
  catCopyAllCount: '复制全部 {count} 条链接',
  catCopyShortCount: '复制 {count} 条',
  catCopiedShort: '已复制 {count} 条',
  catCopiedScoped: '已复制「{name}」{count} 条链接',
  catCopyOtherFormat: '选择复制格式',
  catCopiedAs: '已复制 {count} 条（{format}）',
  catHeaderCount: '{count} 条',
  catClearFilter: '清除分类',
  catFilterScope: '当前筛选 {shown} / 共 {total}',
  catShowAllInCat: '看全部',
  catPin: '置顶分类',
  catUnpin: '取消置顶',
  catFilterPlaceholder: '筛选分类…',
  catFilterBy: '筛选「{name}」',
  catCopyFormat: '链接格式',
  catFormat_urls: '纯链接（每行一个）',
  catFormat_markdown: 'Markdown 列表',
  catFormat_named: '名称 + 链接',
  catSelect: '多选',
  catSelectTitle: '勾选多个项目，一起复制链接或批量分类',
  catSelected: '已选 {count} 个',
  catSelectAll: '全选 {count} 个',
  catSelectNone: '清空',
  catAddTo: '加入分类…',
  catRemoveFrom: '移出「{name}」',
  catDone: '完成',
  catCopied: '已复制 {count} 条链接',
  catNothingToCopy: '没有可复制的链接',
  catAssignTitle: '把 {count} 个项目加入分类',
  catAssignLabel: '分类名称（已有或新建）',
  catAssignPlaceholder: '例如：前端视觉',
  catAssignConfirm: '加入',
  catAssigned: '已把 {count} 个项目加入「{name}」',
  catRemoved: '已把 {count} 个项目移出「{name}」',
  catSaveInto: '保存到「{name}」',
  catEmpty: '还没有分类。勾选项目后点「加入分类…」，或让 AI 给出建议。',
  catRename: '重命名',
  catDelete: '删除',
  catSave: '保存',
  catDeleteConfirmTitle: '删除分类？',
  catDeleteConfirm: '将从 {count} 个项目上移除「{name}」，项目本身仍保留在库中。',
  catRenamed: '已更新 {count} 个项目',
  catQuickPick: '快选：',
  catAiTitle: 'AI 分类建议',
  catAiHelp: '为 {count} 个未分类项目生成分类建议。只发送名称、描述、主题和语言给 DeepSeek；点「应用」前不会写入任何内容。',
  catAiRun: '生成分类建议',
  catAiWorking: '正在请求 DeepSeek…（约 20–60 秒）',
  catAiNone: '所有项目都已有分类。',
  catAiApply: '应用所选',
  catAiApplied: '已为 {count} 个项目分类',
  catAiEmptyResult: '没有返回建议，请重试。',
  catAiGroupHint: '可直接修改分组名称，应用时按新名称保存。',
});

const PINNED_KEY = 'repo-shelf-pinned-cats';
const FORMATS = ['urls', 'markdown', 'named'];
const FORMAT_EXAMPLES = {
  urls: 'https://github.com/owner/repo',
  markdown: '- [owner/repo](url) — desc',
  named: 'owner/repo  https://github.com/owner/repo',
};
const STATUS_KEYS = ['inbox', 'to_investigate', 'tried', 'adopted', 'dismissed'];
const COPY_ICON_D = 'M5 1.5h7.5A1.5 1.5 0 0 1 14 3v8.5h-1.5V3H5zM2 5.5A1.5 1.5 0 0 1 3.5 4h6A1.5 1.5 0 0 1 11 5.5v8A1.5 1.5 0 0 1 9.5 15h-6A1.5 1.5 0 0 1 2 13.5zm1.5 0v8h6v-8z';
const CHECK_ICON_D = 'M13.78 4.22a.75.75 0 0 1 0 1.06l-7.25 7.25a.75.75 0 0 1-1.06 0L2.22 9.28a.751.751 0 0 1 .018-1.042.751.751 0 0 1 1.042-.018L6 10.94l6.72-6.72a.75.75 0 0 1 1.06 0Z';
const PIN_ICON_D = 'M4.456.734a1.75 1.75 0 0 1 2.826.504l.613 1.327a3.08 3.08 0 0 0 2.084 1.707l2.454.584c1.332.317 1.8 1.972.832 2.94L11.06 10l3.72 3.72a.75.75 0 1 1-1.06 1.06L10 11.06l-2.204 2.205c-.968.968-2.623.5-2.94-.832l-.584-2.454a3.08 3.08 0 0 0-1.707-2.084l-1.327-.613a1.75 1.75 0 0 1-.504-2.826Z';
const SLIDERS_ICON_D = 'M6 1.75a1.75 1.75 0 1 0 0 3.5 1.75 1.75 0 0 0 0-3.5ZM1.75 2.75a.75.75 0 0 0 0 1.5h1.75v-1.5H1.75Zm6.75 0v1.5h5.75a.75.75 0 0 0 0-1.5H8.5ZM10.5 6.25a1.75 1.75 0 1 0 0 3.5 1.75 1.75 0 0 0 0-3.5Zm-8.75 1a.75.75 0 0 0 0 1.5H8v-1.5H1.75Zm11.25 0v1.5h1.25a.75.75 0 0 0 0-1.5H13ZM5.5 10.75a1.75 1.75 0 1 0 0 3.5 1.75 1.75 0 0 0 0-3.5Zm-3.75 1a.75.75 0 0 0 0 1.5H3v-1.5H1.75Zm6.25 0v1.5h6.25a.75.75 0 0 0 0-1.5H8Z';
const FORMAT_ICONS = {
  urls: 'M7.775 3.275a.75.75 0 0 0 1.06 1.06l1.25-1.25a2 2 0 1 1 2.83 2.83l-2.5 2.5a2 2 0 0 1-2.83 0 .75.75 0 0 0-1.06 1.06 3.5 3.5 0 0 0 4.95 0l2.5-2.5a3.5 3.5 0 0 0-4.95-4.95l-1.25 1.25Zm-4.69 9.64a2 2 0 0 1 0-2.83l2.5-2.5a2 2 0 0 1 2.83 0 .75.75 0 0 0 1.06-1.06 3.5 3.5 0 0 0-4.95 0l-2.5 2.5a3.5 3.5 0 0 0 4.95 4.95l1.25-1.25a.75.75 0 0 0-1.06-1.06l-1.25 1.25a2 2 0 0 1-2.83 0Z',
  markdown: 'M4.72 3.22a.75.75 0 0 1 1.06 1.06L2.06 8l3.72 3.72a.75.75 0 1 1-1.06 1.06L.47 8.53a.75.75 0 0 1 0-1.06l4.25-4.25Zm6.56 0a.75.75 0 1 0-1.06 1.06L13.94 8l-3.72 3.72a.75.75 0 1 0 1.06 1.06l4.25-4.25a.75.75 0 0 0 0-1.06l-4.25-4.25Z',
  named: 'M5.75 2.5h8.5a.75.75 0 0 1 0 1.5h-8.5a.75.75 0 0 1 0-1.5Zm0 5h8.5a.75.75 0 0 1 0 1.5h-8.5a.75.75 0 0 1 0-1.5Zm0 5h8.5a.75.75 0 0 1 0 1.5h-8.5a.75.75 0 0 1 0-1.5ZM2 14a1 1 0 1 1 0-2 1 1 0 0 1 0 2Zm1-6a1 1 0 1 1-2 0 1 1 0 0 1 2 0ZM2 4a1 1 0 1 1 0-2 1 1 0 0 1 0 2Z',
};

const $ = (sel) => document.querySelector(sel);

export function categoryHue(name) {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return h % 8;
}

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') node.className = v;
    else if (k === 'text') node.textContent = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (v !== undefined && v !== null && v !== false) node.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children) if (c !== null && c !== undefined) node.append(c);
  return node;
}

function svgIcon(pathD, size = 12) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('fill', 'currentColor');
  path.setAttribute('d', pathD);
  svg.append(path);
  return svg;
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Fallback for contexts without the async clipboard API.
    const ta = el('textarea', { style: 'position:fixed;left:-9999px;top:0' });
    ta.value = text;
    document.body.append(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    ta.remove();
    return ok;
  }
}

export function formatLinks(items, format, heading = '') {
  const lines = items.map((it) => {
    if (format === 'markdown') {
      const desc = (it.description || '').replace(/\s+/g, ' ').trim();
      return `- [${it.fullName}](${it.htmlUrl})${desc ? ` — ${desc}` : ''}`;
    }
    if (format === 'named') return `${it.fullName}  ${it.htmlUrl}`;
    return it.htmlUrl;
  });
  if (format === 'markdown' && heading) lines.unshift(`## ${heading} (${items.length})`, '');
  return lines.join('\n');
}

/**
 * ctx: {
 *   api, toast, confirmDialog, state,
 *   listParams(): URLSearchParams for the current query + filters (no paging),
 *   setCategory({ tag, untagged }), refresh(), aiEnabled(): boolean
 * }
 */
export function mountCategories(ctx) {
  const { api, toast, confirmDialog, state } = ctx;
  let filterData = { tagCounts: [], untagged: 0, total: 0 };
  let selecting = false;
  const selected = new Map(); // id -> { id, fullName, htmlUrl, description }
  let lastClickedId = null;
  let copyFeedbackTimer = null;
  const scopeBtnTimers = new WeakMap();

  function loadPinned() {
    try {
      const raw = JSON.parse(localStorage.getItem(PINNED_KEY) || '[]');
      return new Set(Array.isArray(raw) ? raw.filter((x) => typeof x === 'string') : []);
    } catch {
      return new Set();
    }
  }
  const pinned = loadPinned();
  function savePinned() {
    try { localStorage.setItem(PINNED_KEY, JSON.stringify([...pinned])); } catch { /* ignore */ }
  }

  const activeTag = () => state.filters.tag || '';
  const untaggedActive = () => state.filters.untagged === 'true';

  function sortedTagCounts() {
    return [...filterData.tagCounts].sort((a, b) => (pinned.has(a.name) ? 0 : 1) - (pinned.has(b.name) ? 0 : 1));
  }

  // ---------------------------------------------------------------- bar
  async function copyCategoryScope(tag, untagged, heading, btnEl) {
    try {
      const params = new URLSearchParams();
      if (tag) params.set('tag', tag);
      else if (untagged) params.set('untagged', 'true');
      if (state.sort && state.sort !== 'saved') params.set('sort', state.sort);
      const data = await api(`/api/repos/links?${params}`);
      await copyItems(data.items, heading, 'urls', btnEl);
    } catch (err) {
      toast(err.message);
    }
  }

  function renderStatusList() {
    const list = $('#status-list');
    if (!list) return;
    list.innerHTML = '';
    const current = state.filters.status || '';
    const pill = (value, label, dotClass) => el('button', {
      type: 'button',
      class: `status-chip${current === value ? ' active' : ''}`,
      'aria-pressed': String(current === value),
      onclick: () => {
        const next = value && current === value ? '' : value;
        ctx.setStatus?.(next);
      },
    }, dotClass ? el('span', { class: `dot ${dotClass}` }) : null, el('span', { class: 'status-label', text: label }));

    list.append(pill('', t('catAll'), ''));
    for (const s of STATUS_KEYS) {
      list.append(pill(s, t(`status_${s}`), `dot-${s}`));
    }
  }

  function applyCatFilter() {
    const input = $('#cat-filter');
    const list = $('#category-list');
    if (!list) return;
    const q = input && !input.classList.contains('hidden') ? input.value.trim().toLowerCase() : '';
    list.querySelectorAll('.cat-chip[data-cat-name]').forEach((row) => {
      const name = row.dataset.catName || '';
      row.classList.toggle('hidden', Boolean(q) && !name.toLowerCase().includes(q));
    });
    const divider = list.querySelector('.cat-group-divider');
    if (divider) divider.classList.toggle('hidden', Boolean(q));
  }

  function updateStripScrollButtons() {
    const strip = $('#category-strip');
    const wrap = $('#category-strip-wrap');
    if (!strip || !wrap) return;
    const { scrollLeft, scrollWidth, clientWidth } = strip;
    wrap.classList.toggle('can-scroll-left', scrollLeft > 2);
    wrap.classList.toggle('can-scroll-right', scrollLeft + clientWidth < scrollWidth - 2);
  }

  function renderStrip(orderedTags) {
    const strip = $('#category-strip');
    if (!strip) return;
    strip.innerHTML = '';
    const pill = (label, count, active, onClick, hue = null) => el('button', {
      type: 'button',
      class: `strip-chip${active ? ' active' : ''}`,
      'aria-pressed': String(active),
      onclick: onClick,
    },
    hue !== null ? el('span', { class: 'cat-dot', 'data-hue': String(hue) }) : null,
    el('span', { class: 'strip-label', text: label }),
    el('span', { class: 'strip-count', text: String(count) }));

    strip.append(pill(t('catAll'), filterData.total, !activeTag() && !untaggedActive(),
      () => ctx.setCategory({ tag: '', untagged: '' })));
    for (const { name, count } of orderedTags) {
      strip.append(pill(name, count, activeTag() === name,
        () => ctx.setCategory({ tag: name, untagged: '' }), categoryHue(name)));
    }
    if (filterData.untagged > 0 || untaggedActive()) {
      strip.append(pill(t('catUncategorized'), filterData.untagged, untaggedActive(),
        () => ctx.setCategory({ tag: '', untagged: 'true' })));
    }
    strip.querySelector('.strip-chip.active')?.scrollIntoView?.({ inline: 'nearest', block: 'nearest' });
    requestAnimationFrame(updateStripScrollButtons);
  }

  function updateHeaderMeta() {
    const listTitle = $('#list-title');
    if (listTitle) listTitle.textContent = activeTag() || (untaggedActive() ? t('catUncategorized') : t('catAll'));

    const titleDot = $('#list-title-dot');
    if (titleDot) {
      if (activeTag()) {
        titleDot.classList.remove('hidden');
        titleDot.dataset.hue = String(categoryHue(activeTag()));
      } else {
        titleDot.classList.add('hidden');
        delete titleDot.dataset.hue;
      }
    }

    const clearCatBtn = $('#btn-clear-category');
    if (clearCatBtn) {
      clearCatBtn.classList.toggle('hidden', !activeTag() && !untaggedActive());
      clearCatBtn.title = t('catClearFilter');
      clearCatBtn.setAttribute('aria-label', t('catClearFilter'));
    }

    const listCount = $('#list-count');
    if (listCount) listCount.textContent = t('catHeaderCount', { count: state.total });

    const scopeEl = $('#list-filter-scope');
    if (scopeEl) {
      const hasExtra = Boolean(state.filters.status || state.filters.language || state.filters.project || state.filters.archived);
      if ((activeTag() || untaggedActive()) && hasExtra) {
        const catTotal = untaggedActive()
          ? filterData.untagged
          : (filterData.tagCounts.find((x) => x.name === activeTag())?.count ?? state.total);
        scopeEl.replaceChildren(
          el('span', { text: t('catFilterScope', { shown: state.total, total: catTotal }) }),
          el('button', {
            type: 'button',
            class: 'btn-scope-reset',
            text: t('catShowAllInCat'),
            onclick: () => ctx.clearExtraFilters?.(),
          }),
        );
        scopeEl.classList.remove('hidden');
      } else {
        scopeEl.classList.add('hidden');
        scopeEl.replaceChildren();
      }
    }
  }

  function updateCopyButton() {
    const btn = $('#btn-copy-links');
    const labelEl = $('#btn-copy-links .cat-tool-label');
    if (!btn || !labelEl) return;
    btn.title = t('catCopyLinksTitle');
    if (copyFeedbackTimer) return;
    const compact = Boolean($('#app')?.classList.contains('mode-expanded')) || window.innerWidth < 720;
    if (selecting && selected.size > 0) {
      labelEl.textContent = t(compact ? 'catCopySelectedShort' : 'catCopySelected', { count: selected.size });
      btn.disabled = false;
    } else if (state.total > 0) {
      labelEl.textContent = t(compact ? 'catCopyShortCount' : 'catCopyAllCount', { count: state.total });
      btn.disabled = false;
    } else {
      labelEl.textContent = t('catCopyLinks');
      btn.disabled = true;
    }
  }

  function renderBar(data) {
    if (data) filterData = { tagCounts: data.tagCounts || [], untagged: data.untagged ?? 0, total: data.total ?? 0 };
    const orderedTags = sortedTagCounts();

    const catFilter = $('#cat-filter');
    if (catFilter) {
      const showFilter = filterData.tagCounts.length >= 8;
      catFilter.classList.toggle('hidden', !showFilter);
      catFilter.placeholder = t('catFilterPlaceholder');
      if (!showFilter && catFilter.value) catFilter.value = '';
    }

    const list = $('#category-list');
    list.innerHTML = '';
    const chip = (label, count, active, onClick, { extraClass = '', hue = null, tag = '', untagged = '', heading = '', droppable = false, pinnable = false } = {}) => {
      const copyBtn = el('button', {
        type: 'button',
        class: 'cat-copy-btn',
        title: t('catCopyThis'),
        'aria-label': t('catCopyThis'),
        onclick: (e) => {
          e.stopPropagation();
          copyCategoryScope(tag, untagged, heading, copyBtn);
        },
      }, svgIcon(COPY_ICON_D));
      const isPinned = pinnable && pinned.has(tag);
      const pinBtn = pinnable ? el('button', {
        type: 'button',
        class: `cat-pin-btn${isPinned ? ' pinned' : ''}`,
        title: t(isPinned ? 'catUnpin' : 'catPin'),
        'aria-label': t(isPinned ? 'catUnpin' : 'catPin'),
        'aria-pressed': String(isPinned),
        onclick: (e) => {
          e.stopPropagation();
          if (pinned.has(tag)) pinned.delete(tag);
          else pinned.add(tag);
          savePinned();
          renderBar();
        },
      }, svgIcon(PIN_ICON_D, 11)) : null;
      const dot = el('span', { class: 'cat-dot', ...(hue !== null ? { 'data-hue': String(hue) } : {}) });
      const chipBtn = el('button', {
        type: 'button',
        class: 'cat-chip-btn',
        'aria-pressed': String(active),
        onclick: onClick,
      }, dot, el('span', { class: 'cat-label', text: label }), el('span', { class: 'cat-count', text: String(count) }));
      const actions = el('span', { class: 'cat-actions' }, pinBtn, copyBtn);
      const node = el('div', {
        class: `cat-chip${active ? ' active' : ''}${isPinned ? ' pinned' : ''}${extraClass ? ` ${extraClass}` : ''}`,
        ...(pinnable ? { 'data-cat-name': tag } : {}),
      }, chipBtn, actions);

      if (droppable) {
        node.addEventListener('dragover', (e) => {
          e.preventDefault();
          if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
          node.classList.add('drag-over');
        });
        node.addEventListener('dragleave', (e) => {
          if (!node.contains(e.relatedTarget)) node.classList.remove('drag-over');
        });
        node.addEventListener('drop', (e) => {
          e.preventDefault();
          node.classList.remove('drag-over');
          const id = Number(e.dataTransfer?.getData('text/plain'));
          if (Number.isInteger(id) && id > 0) {
            bulk([id], { add: [label] }, 'catDropped', label);
          }
        });
      }
      return node;
    };

    list.append(chip(t('catAll'), filterData.total, !activeTag() && !untaggedActive(),
      () => ctx.setCategory({ tag: '', untagged: '' }), { tag: '', untagged: '', heading: '' }));
    const hasPinned = orderedTags.some((item) => pinned.has(item.name));
    const hasUnpinned = orderedTags.some((item) => !pinned.has(item.name));
    let dividerInserted = false;
    for (const { name, count } of orderedTags) {
      if (hasPinned && hasUnpinned && !dividerInserted && !pinned.has(name)) {
        dividerInserted = true;
        list.append(el('div', { class: 'cat-group-divider', role: 'separator', 'aria-hidden': 'true' }));
      }
      list.append(chip(name, count, activeTag() === name,
        () => ctx.setCategory({ tag: name, untagged: '' }),
        { hue: categoryHue(name), tag: name, untagged: '', heading: name, droppable: true, pinnable: true }));
    }
    if (filterData.untagged > 0 || untaggedActive()) {
      list.append(chip(t('catUncategorized'), filterData.untagged, untaggedActive(),
        () => ctx.setCategory({ tag: '', untagged: 'true' }),
        { extraClass: 'cat-chip-muted', tag: '', untagged: 'true', heading: t('catUncategorized') }));
    }
    list.append(el('button', {
      type: 'button',
      class: 'cat-chip cat-chip-manage',
      onclick: openManager,
    }, svgIcon(SLIDERS_ICON_D, 13), el('span', { class: 'cat-label', text: t('catManage') })));

    applyCatFilter();
    renderStrip(orderedTags);
    renderStatusList();
    updateHeaderMeta();
    updateCopyButton();

    $('#btn-copy-format').title = t('catCopyFormat');
    $('#btn-copy-format').setAttribute('aria-label', t('catCopyFormat'));
    $('#btn-copy-format').setAttribute('aria-expanded', String(!$('#copy-format-menu')?.classList.contains('hidden')));
    $('#btn-select-mode .cat-tool-label').textContent = selecting ? t('catDone') : t('catSelect');
    $('#btn-select-mode').title = t('catSelectTitle');
    $('#btn-select-mode').classList.toggle('active', selecting);
    $('#btn-select-mode').setAttribute('aria-pressed', String(selecting));
    renderSelectionBar();
  }

  // ---------------------------------------------------------------- copy
  async function fetchLinks() {
    const data = await api(`/api/repos/links?${ctx.listParams()}`);
    return data.items;
  }

  function showPrimaryCopyFeedback(count) {
    const btn = $('#btn-copy-links');
    if (!btn) return;
    const labelEl = btn.querySelector('.cat-tool-label');
    const path = btn.querySelector('svg path');
    clearTimeout(copyFeedbackTimer);
    if (!btn.style.minWidth && btn.offsetWidth > 0) {
      btn.style.minWidth = `${btn.offsetWidth}px`;
    }
    btn.classList.add('copied');
    if (path) path.setAttribute('d', CHECK_ICON_D);
    if (labelEl) labelEl.textContent = t('catCopiedShort', { count });
    copyFeedbackTimer = setTimeout(() => {
      copyFeedbackTimer = null;
      btn.classList.remove('copied');
      if (path) path.setAttribute('d', COPY_ICON_D);
      btn.style.minWidth = '';
      updateCopyButton();
    }, 1800);
  }

  function showScopeCopyFeedback(btnEl) {
    if (!btnEl) return;
    const path = btnEl.querySelector('svg path');
    const prev = scopeBtnTimers.get(btnEl);
    if (prev) clearTimeout(prev);
    btnEl.classList.add('copied');
    if (path) path.setAttribute('d', CHECK_ICON_D);
    const timer = setTimeout(() => {
      scopeBtnTimers.delete(btnEl);
      btnEl.classList.remove('copied');
      if (path) path.setAttribute('d', COPY_ICON_D);
    }, 1500);
    scopeBtnTimers.set(btnEl, timer);
  }

  async function copyItems(items, heading = '', fmt = 'urls', btnEl = null) {
    if (!items.length) {
      toast(t('catNothingToCopy'));
      return;
    }
    const ok = await copyText(formatLinks(items, fmt, heading));
    if (!ok) {
      toast(t('errorGeneric'));
      return;
    }
    if (btnEl) {
      if (btnEl.id === 'btn-copy-links') showPrimaryCopyFeedback(items.length);
      else showScopeCopyFeedback(btnEl);
    }
    if (fmt !== 'urls') {
      toast(t('catCopiedAs', { count: items.length, format: t(`catFormat_${fmt}`) }));
    } else if (heading) {
      toast(t('catCopiedScoped', { name: heading, count: items.length }));
    } else {
      toast(t('catCopied', { count: items.length }));
    }
  }

  async function copyCurrent() {
    try {
      if (selecting && selected.size > 0) {
        await copyItems([...selected.values()], '', 'urls', $('#btn-copy-links'));
      } else {
        const heading = activeTag() || (untaggedActive() ? t('catUncategorized') : '');
        await copyItems(await fetchLinks(), heading, 'urls', $('#btn-copy-links'));
      }
    } catch (err) {
      toast(err.message);
    }
  }

  async function copyCurrentWithFormat(fmt) {
    try {
      if (selecting && selected.size > 0) {
        await copyItems([...selected.values()], '', fmt, null);
      } else {
        const heading = activeTag() || (untaggedActive() ? t('catUncategorized') : '');
        await copyItems(await fetchLinks(), heading, fmt, null);
      }
    } catch (err) {
      toast(err.message);
    }
  }

  function closeMenus() {
    const menu = $('#copy-format-menu');
    if (!menu) return false;
    const wasOpen = !menu.classList.contains('hidden');
    const wasInside = wasOpen && menu.contains(document.activeElement);
    menu.classList.add('hidden');
    $('#btn-copy-format')?.setAttribute('aria-expanded', String(!menu.classList.contains('hidden')));
    if (!wasOpen) return false;
    if (wasInside) $('#btn-copy-format')?.focus();
    return true;
  }

  function renderFormatMenu() {
    const menu = $('#copy-format-menu');
    menu.innerHTML = '';
    menu.append(el('div', { class: 'menu-title', text: t('catCopyOtherFormat') }));
    for (const f of FORMATS) {
      menu.append(el('button', {
        type: 'button',
        class: 'menu-item',
        role: 'menuitem',
        onclick: () => {
          closeMenus();
          copyCurrentWithFormat(f);
        },
      },
      el('span', { class: 'menu-item-icon', 'aria-hidden': 'true' }, svgIcon(FORMAT_ICONS[f], 14)),
      el('div', { class: 'menu-item-body' },
        el('div', { class: 'menu-item-label', text: t(`catFormat_${f}`) }),
        el('div', { class: 'menu-item-example', text: FORMAT_EXAMPLES[f] }))));
    }
  }

  // ---------------------------------------------------------------- selection
  function setSelecting(on) {
    selecting = on;
    if (!on) selected.clear();
    lastClickedId = null;
    $('#app').classList.toggle('selecting', on);
    renderBar();
    ctx.rerenderResults();
  }

  function itemInfo(repo) {
    return { id: repo.id, fullName: repo.fullName, htmlUrl: repo.htmlUrl, description: repo.description || '' };
  }

  function toggle(repo, shiftKey) {
    const ids = state.items.map((i) => i.repo.id);
    if (shiftKey && lastClickedId !== null && ids.includes(lastClickedId)) {
      const [a, b] = [ids.indexOf(lastClickedId), ids.indexOf(repo.id)].sort((x, y) => x - y);
      const turnOn = !selected.has(repo.id);
      for (const item of state.items.slice(a, b + 1)) {
        if (turnOn) selected.set(item.repo.id, itemInfo(item.repo));
        else selected.delete(item.repo.id);
      }
    } else if (selected.has(repo.id)) {
      selected.delete(repo.id);
    } else {
      selected.set(repo.id, itemInfo(repo));
    }
    lastClickedId = repo.id;
    syncCheckboxes();
    renderSelectionBar();
  }

  function syncCheckboxes() {
    document.querySelectorAll('#results-list .result-item').forEach((li) => {
      const on = selected.has(Number(li.dataset.id));
      li.classList.toggle('checked', on);
      const box = li.querySelector('.result-check');
      if (box) box.checked = on;
    });
  }

  async function selectAll() {
    try {
      for (const item of await fetchLinks()) selected.set(item.id, item);
      syncCheckboxes();
      renderSelectionBar();
    } catch (err) {
      toast(err.message);
    }
  }

  function clearSelection() {
    selected.clear();
    lastClickedId = null;
    syncCheckboxes();
    renderSelectionBar();
    updateCopyButton();
  }

  function renderSelectionBar() {
    const bar = $('#selection-bar');
    bar.classList.toggle('hidden', !selecting);
    if (!selecting) {
      updateCopyButton();
      return;
    }
    bar.innerHTML = '';
    const n = selected.size;
    bar.append(el('span', { class: 'sel-count', text: t('catSelected', { count: n }) }));
    if (state.total > 0 && n < state.total) {
      bar.append(el('button', { type: 'button', class: 'btn btn-link btn-sm', text: t('catSelectAll', { count: state.total }), onclick: selectAll }));
    }
    if (n > 0) bar.append(el('button', { type: 'button', class: 'btn btn-link btn-sm', text: t('catSelectNone'), onclick: () => { selected.clear(); syncCheckboxes(); renderSelectionBar(); } }));
    bar.append(el('span', { class: 'sel-spacer' }));
    const disabled = n === 0;
    bar.append(el('button', { type: 'button', class: 'btn btn-sm', text: t('catCopyLinks'), disabled, onclick: copyCurrent }));
    bar.append(el('button', { type: 'button', class: 'btn btn-sm btn-primary', text: t('catAddTo'), disabled, onclick: () => openAssign([...selected.keys()]) }));
    if (activeTag()) {
      bar.append(el('button', {
        type: 'button', class: 'btn btn-sm', disabled,
        text: t('catRemoveFrom', { name: activeTag() }),
        onclick: () => bulk([...selected.keys()], { remove: [activeTag()] }, 'catRemoved', activeTag()),
      }));
    }
    updateCopyButton();
  }

  async function bulk(ids, change, doneKey, name) {
    try {
      const { updated } = await api('/api/repos/bulk-tags', { method: 'POST', body: { ids, ...change } });
      toast(t(doneKey, { count: updated, name }));
      selected.clear();
      await ctx.refresh();
      renderSelectionBar();
    } catch (err) {
      toast(err.message);
    }
  }

  // ---------------------------------------------------------------- assign dialog
  function openAssign(ids) {
    const dialog = $('#modal-assign');
    const body = $('#assign-body');
    body.innerHTML = '';
    $('#assign-title').textContent = t('catAssignTitle', { count: ids.length });
    const input = el('input', { type: 'text', id: 'assign-input', maxlength: '100', placeholder: t('catAssignPlaceholder'), autocomplete: 'off' });
    body.append(el('label', { class: 'field' }, el('span', { text: t('catAssignLabel') }), input));
    if (filterData.tagCounts.length) {
      const picks = el('div', { class: 'cat-picks' }, el('span', { class: 'hint', text: t('catQuickPick') }));
      for (const { name } of filterData.tagCounts) {
        picks.append(el('button', { type: 'button', class: 'cat-chip', text: name, onclick: () => { input.value = name; input.focus(); } }));
      }
      body.append(picks);
    }
    const confirm = $('#btn-assign-confirm');
    confirm.textContent = t('catAssignConfirm');
    const submit = async () => {
      const name = input.value.trim();
      if (!name) { input.focus(); return; }
      dialog.close();
      await bulk(ids, { add: [name] }, 'catAssigned', name);
    };
    confirm.onclick = submit;
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); submit(); } });
    dialog.showModal();
    input.focus();
  }

  // ---------------------------------------------------------------- manager dialog
  function openManager() {
    renderManager();
    $('#modal-categories').showModal();
  }

  function renderManager() {
    $('#categories-title').textContent = t('catManageTitle');
    const body = $('#categories-body');
    body.innerHTML = '';
    if (!filterData.tagCounts.length) {
      body.append(el('p', { class: 'hint', text: t('catEmpty') }));
    }
    const list = el('ul', { class: 'cat-manage-list' });
    for (const { name, count } of filterData.tagCounts) {
      const li = el('li', { class: 'cat-manage-row' });
      const label = el('span', { class: 'cat-manage-name', text: name });
      const countEl = el('span', { class: 'cat-count', text: String(count) });
      const renameBtn = el('button', { type: 'button', class: 'btn btn-link btn-sm', text: t('catRename') });
      const deleteBtn = el('button', { type: 'button', class: 'btn btn-link btn-sm cat-danger', text: t('catDelete') });
      renameBtn.addEventListener('click', () => {
        const input = el('input', { type: 'text', class: 'cat-rename-input', maxlength: '100' });
        input.value = name;
        const save = el('button', { type: 'button', class: 'btn btn-sm btn-primary', text: t('catSave') });
        const doSave = async () => {
          const to = input.value.trim();
          if (!to || to === name) { renderManager(); return; }
          await rename(name, to);
        };
        save.addEventListener('click', doSave);
        input.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') { e.preventDefault(); doSave(); }
          if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); renderManager(); }
        });
        li.replaceChildren(input, save);
        input.focus();
        input.select();
      });
      deleteBtn.addEventListener('click', async () => {
        const ok = await confirmDialog({ title: t('catDeleteConfirmTitle'), message: t('catDeleteConfirm', { name, count }) });
        if (ok) await rename(name, '');
      });
      li.append(label, countEl, el('span', { class: 'sel-spacer' }), renameBtn, deleteBtn);
      list.append(li);
    }
    body.append(list);
    if (ctx.aiEnabled()) body.append(renderAiSection());
  }

  async function rename(from, to) {
    try {
      const { updated } = await api('/api/tags/rename', { method: 'POST', body: { from, to } });
      toast(t('catRenamed', { count: updated }));
      if (state.filters.tag === from) state.filters.tag = to;
      if (pinned.has(from)) {
        pinned.delete(from);
        if (to) pinned.add(to);
        savePinned();
      }
      await ctx.refresh();
      renderManager();
    } catch (err) {
      toast(err.message);
    }
  }

  // ---------------------------------------------------------------- AI suggestions
  function renderAiSection() {
    const box = el('section', { class: 'ai-summary cat-ai' });
    box.append(el('h3', {}, el('span', { class: 'badge ai', text: 'AI' }), ` ${t('catAiTitle')}`));
    if (!filterData.untagged) {
      box.append(el('p', { class: 'hint', text: t('catAiNone') }));
      return box;
    }
    box.append(el('p', { class: 'hint', text: t('catAiHelp', { count: Math.min(filterData.untagged, 200) }) }));
    const result = el('div', { class: 'cat-ai-result' });
    const run = el('button', { type: 'button', class: 'btn btn-sm', text: t('catAiRun') });
    run.addEventListener('click', async () => {
      run.disabled = true;
      run.textContent = t('catAiWorking');
      result.innerHTML = '';
      try {
        const data = await api('/api/categories/suggest', {
          method: 'POST',
          body: { lang: getLanguage() === 'zh-CN' ? 'zh' : 'en' },
        });
        renderSuggestions(result, data.suggestions || []);
      } catch (err) {
        result.append(el('p', { class: 'form-message err', text: err.code === 'ai_not_configured' ? t('aiNotConfigured') : err.message }));
      } finally {
        run.disabled = false;
        run.textContent = t('catAiRun');
      }
    });
    box.append(run, result);
    return box;
  }

  function renderSuggestions(container, suggestions) {
    if (!suggestions.length) {
      container.append(el('p', { class: 'hint', text: t('catAiEmptyResult') }));
      return;
    }
    // Group by first suggested category; extra categories stay attached.
    const groups = new Map();
    for (const s of suggestions) {
      const key = s.categories[0];
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(s);
    }
    container.append(el('p', { class: 'hint', text: t('catAiGroupHint') }));
    const groupEls = [];
    for (const [name, items] of [...groups.entries()].sort((a, b) => b[1].length - a[1].length)) {
      const nameInput = el('input', { type: 'text', class: 'cat-rename-input', maxlength: '100' });
      nameInput.value = name;
      const head = el('div', { class: 'cat-ai-group-head' }, nameInput, el('span', { class: 'cat-count', text: String(items.length) }));
      const list = el('ul', { class: 'cat-ai-items' });
      const rows = items.map((s) => {
        const box = el('input', { type: 'checkbox', checked: true });
        const extra = s.categories.slice(1);
        list.append(el('li', {}, el('label', {}, box, ' ', el('span', { class: 'mono', text: s.fullName }),
          extra.length ? el('span', { class: 'badge', text: `+ ${extra.join(', ')}` }) : null,
          s.description ? el('span', { class: 'cat-ai-desc', text: ` — ${s.description}` }) : null)));
        return { s, box, extra };
      });
      groupEls.push({ original: name, nameInput, rows });
      container.append(el('div', { class: 'cat-ai-group' }, head, list));
    }
    const apply = el('button', { type: 'button', class: 'btn btn-primary btn-sm', text: t('catAiApply') });
    apply.addEventListener('click', async () => {
      apply.disabled = true;
      // Collect: category name -> ids (first category may be renamed per group).
      const plan = new Map();
      const renames = new Map(groupEls.map((g) => [g.original, g.nameInput.value.trim() || g.original]));
      const add = (name, id) => {
        if (!plan.has(name)) plan.set(name, new Set());
        plan.get(name).add(id);
      };
      for (const g of groupEls) {
        for (const { s, box, extra } of g.rows) {
          if (!box.checked) continue;
          add(renames.get(g.original), s.id);
          for (const e of extra) add(renames.get(e) || e, s.id);
        }
      }
      const touched = new Set();
      try {
        for (const [name, ids] of plan) {
          await api('/api/repos/bulk-tags', { method: 'POST', body: { ids: [...ids], add: [name] } });
          ids.forEach((id) => touched.add(id));
        }
        toast(t('catAiApplied', { count: touched.size }));
        await ctx.refresh();
        renderManager();
      } catch (err) {
        toast(err.message);
        apply.disabled = false;
      }
    });
    container.append(el('div', { class: 'modal-actions' }, apply));
  }

  // ---------------------------------------------------------------- wiring
  $('#btn-copy-links').addEventListener('click', copyCurrent);
  $('#btn-copy-format').addEventListener('click', (e) => {
    e.stopPropagation();
    const menu = $('#copy-format-menu');
    if (!menu.classList.contains('hidden')) {
      closeMenus();
      return;
    }
    renderFormatMenu();
    menu.classList.remove('hidden');
    $('#btn-copy-format')?.setAttribute('aria-expanded', String(!menu.classList.contains('hidden')));
    menu.style.right = 'auto';
    menu.style.left = '0px';
    const r = $('#btn-copy-format').getBoundingClientRect();
    const mw = menu.offsetWidth || 200;
    const mh = menu.offsetHeight || 140;
    const top = Math.max(8, Math.min(r.bottom + 4, window.innerHeight - mh - 8));
    const left = Math.max(8, Math.min(r.right - mw, window.innerWidth - mw - 8));
    menu.style.top = `${Math.round(top)}px`;
    menu.style.left = `${Math.round(left)}px`;
    menu.querySelector('.menu-item')?.focus();
  });
  $('#copy-format-menu')?.addEventListener('keydown', (e) => {
    const menu = $('#copy-format-menu');
    const items = [...menu.querySelectorAll('.menu-item')];
    if (!items.length) return;
    const idx = items.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      e.stopPropagation();
      items[(idx + 1) % items.length].focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      e.stopPropagation();
      items[(idx - 1 + items.length) % items.length].focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      e.stopPropagation();
      items[0].focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      e.stopPropagation();
      items[items.length - 1].focus();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closeMenus();
    }
  });
  document.addEventListener('click', (e) => {
    const menu = $('#copy-format-menu');
    if (!menu.classList.contains('hidden') && !e.target.closest('#copy-format-menu') && !e.target.closest('#btn-copy-format')) {
      menu.classList.add('hidden');
      $('#btn-copy-format')?.setAttribute('aria-expanded', String(!menu.classList.contains('hidden')));
    }
  });
  $('#btn-select-mode').addEventListener('click', () => setSelecting(!selecting));
  $('#btn-clear-category')?.addEventListener('click', () => {
    ctx.setCategory({ tag: '', untagged: '' });
  });

  const catFilter = $('#cat-filter');
  if (catFilter) {
    catFilter.addEventListener('input', applyCatFilter);
    catFilter.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && catFilter.value) {
        e.preventDefault();
        e.stopPropagation();
        catFilter.value = '';
        applyCatFilter();
      }
    });
  }

  const strip = $('#category-strip');
  if (strip) {
    strip.addEventListener('wheel', (e) => {
      if (strip.scrollWidth <= strip.clientWidth) return;
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        e.preventDefault();
        strip.scrollLeft += e.deltaY;
      }
    }, { passive: false });
    strip.addEventListener('scroll', updateStripScrollButtons, { passive: true });
  }
  $('#btn-strip-left')?.addEventListener('click', () => {
    $('#category-strip')?.scrollBy({ left: -180, behavior: 'smooth' });
  });
  $('#btn-strip-right')?.addEventListener('click', () => {
    $('#category-strip')?.scrollBy({ left: 180, behavior: 'smooth' });
  });
  window.addEventListener('resize', () => {
    updateCopyButton();
    updateStripScrollButtons();
  });

  renderBar();

  return {
    renderBar,
    renderStatusList,
    updateCopyButton,
    updateStripScrollButtons,
    copyCurrent,
    clearSelection,
    get selecting() { return selecting; },
    isSelected: (id) => selected.has(id),
    toggle,
    exitSelecting: () => { if (selecting) setSelecting(false); },
    onResultsRendered: () => {
      if (selecting) {
        syncCheckboxes();
        renderSelectionBar();
      }
      updateHeaderMeta();
      updateCopyButton();
    },
    activeCategory: () => activeTag() || null,
    closeMenus,
  };
}
