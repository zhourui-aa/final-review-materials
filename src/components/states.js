import { escapeHtml } from '../core/dom.js';

export function renderLoading(text = '加载中…') {
  return `<div class="state-block">
    <div class="spinner"></div>
    <p>${escapeHtml(text)}</p>
  </div>`;
}

export function renderEmpty(message = '暂无数据', hint = '') {
  return `<div class="state-block">
    <h3>${escapeHtml(message)}</h3>
    ${hint ? `<p class="muted">${escapeHtml(hint)}</p>` : ''}
  </div>`;
}

export function renderError(message = '出错了', hint = '') {
  return `<div class="state-block">
    <h3>⚠️ ${escapeHtml(message)}</h3>
    ${hint ? `<p class="muted">${escapeHtml(hint)}</p>` : ''}
  </div>`;
}

export function renderToast(toast) {
  if (!toast) return '';
  const type = toast.type === 'success' ? 'toast-success' : toast.type === 'error' ? 'toast-error' : '';
  return `<div class="toast ${type}">${escapeHtml(toast.message)}</div>`;
}

const LEVEL_TEXT = { strong: 'strong 掌握', medium: 'medium 一般', weak: 'weak 薄弱', untested: '未测' };

export function levelBadge(level) {
  const lv = level || 'untested';
  return `<span class="lv lv-${escapeHtml(lv)}">${LEVEL_TEXT[lv] || escapeHtml(lv)}</span>`;
}
