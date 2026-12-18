// 页面 1：权重模型 —— 知识库 + 题库 + 考试题 → 知识点权重
import { escapeHtml } from '../core/dom.js';
import { renderLoading, renderError } from '../components/states.js';
import { radarSVG } from '../components/radarChart.js';
import { getEngineContext, sourceLabel } from '../lib/engineDataset.js';

export async function mount(container) {
  container.innerHTML = renderLoading('加载知识库 / 题库 / 考试题…');
  try {
    const { dataset, model, source } = await getEngineContext();
    const subjectName = dataset.subject?.name || dataset.subject?.shortName || '主学科';
    const roots = model.rootTopics;
    const weights = model.weights;
    const wById = new Map(weights.map((w) => [w.topicId, w]));

    const labels = roots.map((r) => r.topicName);
    const radar = radarSVG({
      labels,
      series: [{ values: roots.map((r) => r.weight), fill: '#2f6da3', opacity: 0.25 }],
      size: 320
    });

    const rows = roots.map((r) => {
      const w = wById.get(r.topicId) || {};
      return `
        <tr>
          <td><b>${escapeHtml(r.topicName)}</b></td>
          <td>${w.examCount ?? 0}</td>
          <td>${w.bankCount ?? 0}</td>
          <td><b>${(Number(r.weight) * 100).toFixed(1)}%</b></td>
          <td>${w.confidence === 'low' ? '<span class="lv lv-medium">low（n&lt;3）</span>' : '<span class="lv lv-strong">ok</span>'}</td>
        </tr>`;
    }).join('');

    // 知识库二级节点摘要
    const children = new Map(roots.map((r) => [r.topicId, []]));
    for (const t of dataset.topics) {
      if (t.parentId && children.has(t.parentId)) children.get(t.parentId).push(t.name);
    }
    const treeHtml = roots.map((r) => {
      const kids = children.get(r.topicId) || [];
      return `<div style="margin-bottom:6px">
        <b>${escapeHtml(r.topicName)}</b>
        <span class="muted small">（${kids.length} 个二级知识点${kids.length ? '：' + escapeHtml(kids.slice(0, 3).join('、')) + (kids.length > 3 ? '…' : '') : ''}）</span>
      </div>`;
    }).join('');

    const examQuestionCount = weights.reduce((s, w) => s + (w.examCount || 0), 0);

    container.innerHTML = `
      <div class="card">
        <h1>知识点权重模型</h1>
        <p class="muted">${escapeHtml(subjectName)} · 知识库（知识点树）+ 题库 + 考试题目 → <code>engine.buildModel()</code></p>
        <div class="row">
          <span class="pill">数据源：${escapeHtml(sourceLabel(source))}</span>
          <span class="pill">题库 ${dataset.questions.length} 题</span>
          <span class="pill">一级知识点 ${roots.length} 个</span>
          <span class="pill">考试卷 ${model.totals?.examPaperCount ?? dataset.examPapers.length} 套</span>
          <span class="pill">考试题 ${examQuestionCount} 道</span>
        </div>
      </div>

      <div class="card">
        <div class="card-title"><h2>权重公式（锁定参数）</h2></div>
        <p class="small">weight = <b>0.6 × 试卷题量占比 + 0.4 × 题库题量占比</b>；地板值 0.05 后归一化到 1；二级知识点向上归组到一级根节点；试卷样本 n &lt; 3 标 low 置信。</p>
      </div>

      <div class="grid-2">
        <div class="card">
          <div class="card-title"><h2>权重雷达</h2><span class="tag">weight 之和 = 1</span></div>
          <div class="radar-wrap">${radar}</div>
          <div class="legend"><i style="background:#2f6da3"></i>知识点权重</div>
        </div>
        <div class="card">
          <div class="card-title"><h2>各知识点权重</h2></div>
          <table class="table">
            <thead><tr><th>一级知识点</th><th>试卷题数</th><th>题库题数</th><th>权重</th><th>置信度</th></tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      </div>

      <div class="card">
        <div class="card-title"><h2>知识库结构</h2><span class="tag">二级知识点向上归组</span></div>
        ${treeHtml}
      </div>`;
  } catch (err) {
    container.innerHTML = renderError('加载权重模型失败', err?.message || '请稍后重试');
  }
}
