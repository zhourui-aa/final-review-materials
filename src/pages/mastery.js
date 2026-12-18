// 页面 2：掌握度画像 —— 权重模型 + 作答证据 → 雷达 / 掌握度 / 优先级 / 通过率区间
import { escapeHtml } from '../core/dom.js';
import { renderLoading, renderError, levelBadge } from '../components/states.js';
import { radarSVG } from '../components/radarChart.js';
import { getEngineContext, sourceLabel } from '../lib/engineDataset.js';
import { assessMastery, buildRootMapper } from '../../engine/index.js';

/** 给每题构造一个「错误答案」，用于模拟作答（确定性，无随机） */
function wrongAnswerFor(q) {
  if (q.type === 'multi_choice') {
    if (Array.isArray(q.answer) && q.answer.length > 1) return [q.answer[0]];
    const k = (q.options || []).map((o) => o.key).find((k2) => !(q.answer || []).includes(k2));
    return k ? [k] : [];
  }
  if (q.type === 'single_choice' || q.type === 'judge') {
    return (q.options || []).map((o) => o.key).find((k) => k !== q.answer) ?? '';
  }
  return String(q.answer) === '0' ? '1' : '0';
}

/** 按「每个一级知识点的正确率」确定性地生成作答证据（交给引擎去判分） */
function simulateAnswers(dataset, model, accuracyByRoot) {
  const rootOf = buildRootMapper(model.topics);
  const byRoot = new Map(model.rootTopics.map((r) => [r.topicId, []]));

  for (const q of dataset.questions) {
    const root = rootOf(q.topicId);
    if (root && byRoot.has(root)) byRoot.get(root).push(q);
  }

  const answers = [];
  for (const [root, qs] of byRoot) {
    const acc = Number(accuracyByRoot[root] ?? 50);
    if (qs.length) {
      const keep = Math.round((qs.length * acc) / 100);
      qs.forEach((q, i) => {
        answers.push({
          questionId: q.id,
          userAnswer: i < keep ? q.answer : wrongAnswerFor(q)
        });
      });
    } else {
      // 没有题库时（例如从 Word 文档导入）：用该知识点维度的模拟作答（每维度 8 题）
      const N = 8;
      const keep = Math.round((N * acc) / 100);
      for (let i = 0; i < N; i++) {
        answers.push({ topicId: root, isCorrect: i < keep, difficulty: 2 });
      }
    }
  }
  return answers;
}

export async function mount(container) {
  container.innerHTML = renderLoading('加载权重模型…');
  try {
    const { dataset, model, source } = await getEngineContext();
    const roots = model.rootTopics;

    // 默认模拟：优/中/弱分布（按一级知识点顺序循环取用）
    const defaults = [100, 60, 90, 25, 40];
    const accuracy = {};
    roots.forEach((r, i) => { accuracy[r.topicId] = defaults[i % defaults.length]; });

    let targetScore = 85;

    container.innerHTML = `
      <div class="card">
        <h1>掌握度画像</h1>
        <p class="muted">权重模型 + 作答证据 → <code>engine.assessMastery()</code>：五维雷达 · 知识点掌握度 · 复习优先级 · 通过率区间</p>
        <span class="pill">数据源：${escapeHtml(sourceLabel(source))}</span>
        ${source === 'imported' ? '<a class="small" href="#/import" style="margin-left:6px">去导入 / 恢复默认数据</a>' : ''}
      </div>

      <div class="card">
        <div class="card-title"><h2>模拟作答证据</h2><span class="tag">拖动各知识点正确率，作答由题库自动生成并交引擎判分</span></div>
        <div id="sim-sliders">
          ${roots.map((r) => `
            <div class="bar-row" style="margin:10px 0">
              <div class="lab" style="flex:0 0 160px">${escapeHtml(r.topicName)}</div>
              <input type="range" min="0" max="100" step="5" value="${accuracy[r.topicId]}" data-root="${escapeHtml(r.topicId)}" style="flex:1" />
              <b data-val="${escapeHtml(r.topicId)}" style="width:48px;text-align:right">${accuracy[r.topicId]}%</b>
            </div>`).join('')}
        </div>
        <div class="row" style="margin-top:8px">
          <label class="field" style="margin:0"><span>目标分</span><input id="target-score" type="number" min="0" max="100" value="${targetScore}" style="width:100px" /></label>
        </div>
      </div>

      <div id="mastery-result"></div>`;

    const resultEl = container.querySelector('#mastery-result');

    function renderResult() {
      const answers = simulateAnswers(dataset, model, accuracy);
      const report = assessMastery(model, answers, { targetScore });
      const tm = report.topicMastery;

      const radar = radarSVG({
        labels: report.radar.labels,
        series: [{ values: report.radar.values.map((v) => v ?? 0), fill: '#2d8a7a', opacity: 0.32 }],
        size: 320
      });

      const rows = tm.map((m) => `
        <tr>
          <td><b>${escapeHtml(m.topicName)}</b></td>
          <td>${(Number(m.weight) * 100).toFixed(1)}%</td>
          <td>${m.correct}/${m.total}</td>
          <td>${m.score ?? '—'}</td>
          <td>${levelBadge(m.level)}</td>
          <td>${escapeHtml(m.confidence)}</td>
        </tr>`).join('');

      const priorityHtml = report.priority.map((p, i) => `
        <div class="plan"><b>第 ${i + 1} 优先：${escapeHtml(p.topicName)}</b>
          —— 权重 ${(p.weight * 100).toFixed(1)}%，掌握 ${p.score} 分（${escapeHtml(p.level)}），优先级 ${p.priority}
          ${i === 0 ? ' 👈 又重要又薄弱，从这里开始' : ''}
        </div>`).join('');

      const pe = report.passEstimate;
      const passHtml = pe
        ? `<p><b>预估得分区间：${pe.low} ~ ${pe.high} 分</b>（点估计 ${pe.predictedScore} 分 · 把握度 ${escapeHtml(pe.confidence)}）</p>
           <p class="small">目标 ${pe.targetScore} 分达成概率约 <b>${pe.targetChance}%</b>；依据 ${pe.sampleSize} 道作答。</p>
           <p class="small muted">输出区间而非单一通过率：样本量小的时候不假装精确。</p>`
        : '<p class="muted">暂无作答数据</p>';

      resultEl.innerHTML = `
        <div class="card">
          <div class="spread">
            <div>
              <h1>诊断结果</h1>
              <p class="muted">作答 ${report.overall.total} 题 · 答对 ${report.overall.correct} 题 · 正确率 ${report.overall.score}%</p>
            </div>
            <div style="text-align:right">
              <div class="score-big">${report.overall.score}</div>
              <div class="muted small">正确率（百分制）</div>
            </div>
          </div>
        </div>

        <div class="grid-2">
          <div class="card">
            <div class="card-title"><h2>五维掌握度雷达</h2></div>
            <div class="radar-wrap">${radar}</div>
            <div class="legend"><i style="background:#2d8a7a"></i>掌握度 score/100</div>
          </div>
          <div class="card">
            <div class="card-title"><h2>知识点掌握度</h2><span class="tag">难度加权 1/2/3</span></div>
            <table class="table">
              <thead><tr><th>知识点</th><th>权重</th><th>对/总</th><th>score</th><th>等级</th><th>置信度</th></tr></thead>
              <tbody>${rows}</tbody>
            </table>
          </div>
        </div>

        <div class="card">
          <div class="card-title"><h2>复习优先级</h2><span class="tag">priority = weight × (100 − score)</span></div>
          ${priorityHtml || '<p class="muted">暂无已测知识点</p>'}
        </div>

        <div class="card">
          <div class="card-title"><h2>考试通过率预估</h2><span class="tag">得分区间 + 把握度</span></div>
          ${passHtml}
        </div>`;
    }

    container.querySelectorAll('#sim-sliders input[type=range]').forEach((slider) => {
      slider.oninput = () => {
        const rootId = slider.getAttribute('data-root');
        accuracy[rootId] = Number(slider.value);
        const valEl = container.querySelector(`[data-val="${rootId}"]`);
        if (valEl) valEl.textContent = `${slider.value}%`;
        renderResult();
      };
    });

    const targetInput = container.querySelector('#target-score');
    targetInput.onchange = () => {
      const v = Number(targetInput.value);
      targetScore = Number.isFinite(v) ? Math.max(0, Math.min(100, v)) : 85;
      renderResult();
    };

    renderResult();
  } catch (err) {
    container.innerHTML = renderError('加载掌握度画像失败', err?.message || '请稍后重试');
  }
}
