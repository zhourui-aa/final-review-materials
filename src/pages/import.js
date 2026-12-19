// 页面 3：数据导入（Word 文档）—— 知识点文档 / 考试试卷 / 复习文档 → 解析 → 算法结果
import { escapeHtml, formatDateTime } from '../core/dom.js';
import { renderError } from '../components/states.js';
import {
  readDocumentFile, parseTopicsFromText, parseExamPaperFromText, parseReviewDoc
} from '../lib/docImport.js';
import {
  saveImportedDataset, clearImportedDataset, getImportedDataset, getEngineContext
} from '../lib/engineDataset.js';

export async function mount(container, ctx) {
  const state = {
    topicText: null,
    examText: null,
    reviewText: null,
    reviewPageTexts: null,
    topicTitle: '',
    examTitle: '',
    reviewTitle: '',
    topicFileName: '',
    examFileName: '',
    reviewFileName: '',
    topicsResult: null,
    examResult: null,
    reviewResult: null,
    appliedModel: null,
    errors: {}
  };

  // 考试/复习文档的解析依赖知识点 keywords：重新推导
  function recompute() {
    state.errors.exam = null;
    state.errors.review = null;

    if (state.examText && state.topicsResult) {
      try {
        state.examResult = parseExamPaperFromText(state.examText, state.topicsResult.topics, {
          title: state.examTitle || '导入试卷'
        });
      } catch (err) {
        state.examResult = null;
        state.errors.exam = err.message;
      }
    } else if (state.examText && !state.topicsResult) {
      state.examResult = null;
    }

    if (state.reviewText && state.topicsResult) {
      try {
        state.reviewResult = parseReviewDoc(state.reviewText, state.topicsResult.topics, {
          title: state.reviewTitle || '复习文档',
          pageTexts: state.reviewPageTexts
        });
      } catch (err) {
        state.reviewResult = null;
        state.errors.review = err.message;
      }
    } else if (state.reviewText && !state.topicsResult) {
      state.reviewResult = null;
    }
  }

  async function handleUpload(kind, file) {
    state.errors[kind] = null;
    try {
      const { text, pageTexts } = await readDocumentFile(file);
      const title = file.name.replace(/\.(docx|pdf)$/i, '');
      if (kind === 'topics') {
        state.topicText = text;
        state.topicTitle = title;
        state.topicFileName = file.name;
        try {
          state.topicsResult = parseTopicsFromText(text);
        } catch (err) {
          state.topicsResult = null;
          state.errors.topics = err.message;
        }
      } else if (kind === 'exam') {
        state.examText = text;
        state.examTitle = title;
        state.examFileName = file.name;
      } else {
        state.reviewText = text;
        state.reviewTitle = title;
        state.reviewFileName = file.name;
        state.reviewPageTexts = pageTexts;
      }
    } catch (err) {
      state.errors[kind] = err.message;
    }
    recompute();
    render();
  }

  async function applyImport() {
    if (!state.topicsResult || !state.examResult) return;
    try {
      const now = new Date().toISOString();
      const ds = {
        subject: {
          id: 'subj_imported',
          name: state.topicTitle || '导入学科',
          shortName: state.topicTitle || '导入学科',
          description: '由 Word 文档导入',
          isPrimary: true,
          status: 'active',
          questionCount: 0
        },
        topics: state.topicsResult.topics,
        questions: [],
        examPapers: [state.examResult.examPaper],
        focusItems: state.reviewResult ? state.reviewResult.focusItems : [],
        importedAt: now,
        sourceFiles: {
          topics: state.topicFileName || null,
          exam: state.examFileName || null,
          review: state.reviewFileName || null
        }
      };
      saveImportedDataset(ds);
      const c = await getEngineContext();
      state.appliedModel = c.model;
      state.errors.apply = null;
      render();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      state.errors.apply = err?.message || '生成失败';
      render();
    }
  }

  // ---------------- 预览 HTML ----------------

  function previewTopics() {
    if (state.errors.topics) return renderError('知识点文档解析失败', state.errors.topics);
    if (!state.topicsResult) return '';
    const topics = state.topicsResult.topics;
    const roots = topics.filter((t) => !t.parentId);
    const kids = topics.filter((t) => t.parentId);
    const list = roots.map((r) => {
      const n = kids.filter((k) => k.parentId === r.id).length;
      return `${escapeHtml(r.name)}（${n} 个二级）`;
    }).join('<br>');
    return `<div class="result-box ok">
      <b>已解析：一级知识点 ${roots.length} 个 · 二级知识点 ${kids.length} 个</b>
      <div class="small" style="margin-top:4px">${list}</div>
      ${(state.topicsResult.warnings || []).map((w) => `<div class="small" style="color:var(--color-warn)">⚠️ ${escapeHtml(w)}</div>`).join('')}
    </div>`;
  }

  function previewExam() {
    if (state.errors.exam) return renderError('考试试卷解析失败', state.errors.exam);
    if (state.examText && !state.topicsResult) {
      return '<p class="muted small">已读取试卷文本，等待「知识点文档」解析后自动归类题目。</p>';
    }
    if (!state.examResult) return '';
    const st = state.examResult.stats;
    const bars = st.perTopic.map((p) => `
      <div class="bar-row">
        <div class="lab">${escapeHtml(p.topicName)}</div>
        <div class="bar-wrap"><div class="bar bar-b" style="width:${st.classifiedCount ? Math.round((p.count / st.classifiedCount) * 100) : 0}%"></div></div>
        <div class="bar-num">${p.count} 题</div>
      </div>`).join('');
    return `<div class="result-box ok">
      <b>识别题目 ${st.questionCount} 道 · 归类成功 ${st.classifiedCount} 道${st.unclassifiedCount ? ` · 未归类 ${st.unclassifiedCount} 道` : ''}</b>
      <div style="margin-top:6px">${bars || '<span class="muted small">暂无归类</span>'}</div>
    </div>`;
  }

  function previewReview() {
    if (state.errors.review) return renderError('复习文档解析失败', state.errors.review);
    if (state.reviewText && !state.topicsResult) {
      return '<p class="muted small">已读取复习文档文本，等待「知识点文档」解析后自动生成重点清单。</p>';
    }
    if (!state.reviewResult) return '';
    const items = state.reviewResult.focusItems || [];
    const list = items.length
      ? `<ol class="small" style="margin:6px 0 0 18px">${items.slice(0, 6).map((f) => `<li><b>${escapeHtml(f.keyword)}</b> → ${escapeHtml(f.matchedTopicName)}（重点度 ${f.score} · 出现 ${f.hitCount} 次 · 第 ${(f.sourcePages || []).join('、')} 页）</li>`).join('')}</ol>`
      : '<p class="muted small">未识别到明显重点（文档里没有命中知识点关键词）</p>';
    return `<div class="result-box ok">
      <b>已分析：约 ${state.reviewResult.pageCount} 页 · ${state.reviewResult.charCount} 字 · 重点 ${items.length} 条</b>
      ${list}
    </div>`;
  }

  function uploadCard(kind, heading, desc, preview) {
    const fileName = kind === 'topics' ? state.topicFileName : kind === 'exam' ? state.examFileName : state.reviewFileName;
    return `
      <div class="card">
        <div class="card-title"><h2>${heading}</h2><span class="tag">${desc}</span></div>
        <div class="row">
          <label class="btn btn-sm" style="cursor:pointer">选择文档（.docx / .pdf）
            <input type="file" accept=".docx,.pdf" data-kind="${kind}" hidden />
          </label>
          <span class="muted small">${fileName ? `已读取：${escapeHtml(fileName)}` : '尚未选择文件'}</span>
        </div>
        <div style="margin-top:8px">${preview}</div>
      </div>`;
  }

  function appliedHtml() {
    if (!state.appliedModel) return '';
    const roots = state.appliedModel.rootTopics;
    const rows = roots.map((r) => `
      <tr><td><b>${escapeHtml(r.topicName)}</b></td><td>${(Number(r.weight) * 100).toFixed(1)}%</td></tr>`).join('');
    const hasBank = state.appliedModel.totals && state.appliedModel.totals.bankQuestions > 0;
    return `
      <div class="card">
        <div class="card-title"><h2>生成的算法结果</h2><span class="tag">已应用到「权重模型」与「掌握度画像」</span></div>
        <p class="small muted">权重 = 0.6 × 试卷占比 + 0.4 × 题库占比${hasBank ? '' : '（未导入题库 → 退化为试卷分布占比）'}；地板 0.05 归一化到 1。</p>
        <table class="table">
          <thead><tr><th>一级知识点</th><th>权重</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
        <div class="row" style="margin-top:10px">
          <a class="btn btn-primary" href="#/weights">查看权重模型 →</a>
          <a class="btn" href="#/mastery">查看掌握度画像 →</a>
        </div>
      </div>`;
  }

  function bannerHtml() {
    const imported = getImportedDataset();
    if (!imported) return '';
    const files = imported.sourceFiles
      ? [imported.sourceFiles.topics, imported.sourceFiles.exam, imported.sourceFiles.review].filter(Boolean).join(' / ')
      : '';
    return `
      <div class="card">
        <div class="spread">
          <div>
            <b>当前正在使用本地导入的数据</b>
            <p class="muted small">${escapeHtml(imported.subject?.name || '导入学科')} · 导入时间 ${formatDateTime(imported.importedAt)}${files ? ` · 文件：${escapeHtml(files)}` : ''}</p>
          </div>
          <button class="btn btn-sm btn-danger" id="clear-imported">恢复默认数据</button>
        </div>
      </div>`;
  }

  function render() {
    const canApply = !!(state.topicsResult && state.examResult);
    const summary = canApply
      ? `知识点 ${state.topicsResult.topics.length} 个 · 试卷归类 ${state.examResult.stats.classifiedCount} 道${state.reviewResult ? ` · 重点 ${state.reviewResult.focusItems.length} 条` : ' · 未上传复习文档（不生成重点分析）'}`
      : '需要先解析「知识点文档」和「考试试卷」';

    container.innerHTML = `
      <div class="card">
        <h1>数据导入（Word / PDF 文档）</h1>
        <p class="muted">上传三份文档（.docx 或 .pdf；电子版 PDF 有文字层可读，扫描图片版无法提取），本地解析后生成对应的算法结果：</p>
        <p class="small muted">① 知识点文档 → 知识库（一级 / 二级知识点树 + 关键词）　② 考试试卷 → 拆题并归类 → 权重模型输入　③ 复习文档 → 重点分析（关键词命中 / 重点度 / 来源页）</p>
      </div>
      ${bannerHtml()}
      ${uploadCard('topics', '① 知识点文档', '→ 知识库 topics', previewTopics())}
      ${uploadCard('exam', '② 考试试卷', '→ 拆题 + 归类 → examPapers（权重输入）', previewExam())}
      ${uploadCard('review', '③ 复习文档', '→ 重点分析（关键词 × 位置加权）', previewReview())}
      <div class="card">
        <div class="spread">
          <div>
            <h2>生成算法结果</h2>
            <p class="muted small">${summary}</p>
          </div>
          <button class="btn btn-primary" id="apply-import" ${canApply ? '' : 'disabled'}>生成算法结果</button>
        </div>
        ${state.errors.apply ? `<div style="margin-top:10px">${renderError('生成失败', state.errors.apply)}</div>` : ''}
      </div>
      ${appliedHtml()}`;

    container.querySelectorAll('input[type=file][data-kind]').forEach((inp) => {
      inp.onchange = () => {
        const f = inp.files?.[0];
        if (f) handleUpload(inp.getAttribute('data-kind'), f);
      };
    });
    const applyBtn = container.querySelector('#apply-import');
    if (applyBtn) applyBtn.onclick = applyImport;
    const clearBtn = container.querySelector('#clear-imported');
    if (clearBtn) {
      clearBtn.onclick = () => {
        clearImportedDataset();
        state.appliedModel = null;
        render();
      };
    }
  }

  render();
}
