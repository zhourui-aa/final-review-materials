import { escapeHtml } from '../core/dom.js';

const LINKS = [
  { path: '/weights', label: '权重模型' },
  { path: '/mastery', label: '掌握度画像' },
  { path: '/import', label: '数据导入' }
];

export function renderNavbar(curPath = '/') {
  const activePath = curPath === '/' ? '/weights' : curPath;
  const links = LINKS.map((l) => {
    const active = activePath === l.path;
    return `<a href="#${l.path}" class="${active ? 'active' : ''}">${escapeHtml(l.label)}</a>`;
  }).join('');
  return `<header class="navbar">
    <div class="navbar-inner">
      <a class="brand" href="#/weights">掌握度引擎 · G2 算法演示</a>
      <nav class="nav-links">${links}</nav>
    </div>
  </header>`;
}
