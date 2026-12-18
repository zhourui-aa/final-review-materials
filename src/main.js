// 简化版前端入口：只演示 G2 算法模块（掌握度引擎）——2 个页面
//   #/weights  权重模型（知识库 + 题库 + 考试题 → 权重）
//   #/mastery  掌握度画像（权重模型 + 作答证据 → 掌握度/雷达/优先级/通过率）
import './styles/tokens.css';
import './styles/base.css';

import { createRouter } from './core/router.js';
import { renderNavbar } from './components/navbar.js';
import { renderError } from './components/states.js';
import * as weightsPage from './pages/weights.js';
import * as masteryPage from './pages/mastery.js';
import * as importPage from './pages/import.js';

const app = document.getElementById('app');
app.innerHTML = `
  <div id="nav-slot"></div>
  <main id="view" class="page"></main>`;

const navSlot = document.getElementById('nav-slot');
const view = document.getElementById('view');

const notFoundPage = {
  mount(container) {
    container.innerHTML = `
      <div class="card">${renderError('页面不存在', '这里只提供「权重模型」与「掌握度画像」两个算法演示页')}</div>
      <a class="btn btn-primary" href="#/weights">返回权重模型</a>`;
  }
};

const routes = [
  { path: '/', page: weightsPage },
  { path: '/weights', page: weightsPage },
  { path: '/mastery', page: masteryPage },
  { path: '/import', page: importPage },
  { path: '*', page: notFoundPage }
];

let cleanup = null;

async function runPage(match) {
  if (typeof cleanup === 'function') {
    try { cleanup(); } catch { /* ignore */ }
  }
  cleanup = null;
  view.innerHTML = '';

  try {
    const ret = await match.route.page.mount(view, {
      params: match.params,
      query: match.query,
      navigate: router.navigate
    });
    cleanup = typeof ret === 'function' ? ret : null;
  } catch (err) {
    view.innerHTML = renderError('页面加载失败', err?.message || '请稍后重试');
  }
}

const router = createRouter(routes, {
  onChange(match) {
    navSlot.innerHTML = renderNavbar(match.path);
    runPage(match);
  }
});

router.start();
