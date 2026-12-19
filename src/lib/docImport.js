// Word（.docx）文档解析：知识点文档 / 考试试卷 / 复习文档 → 掌握度引擎的输入与重点分析
// 纯本地解析（mammoth 提取文本），无后端依赖；解析规则确定性、可复现
import { analyzeFocus, countOccurrences } from './rules.js';
import { buildRootMapper } from '../../engine/index.js';

// ---------------- 读取 .docx ----------------

export async function readDocxText(file) {
  if (!file) throw new Error('请选择 .docx 文件');
  const name = String(file.name || '').toLowerCase();
  if (!name.endsWith('.docx')) {
    throw new Error('仅支持 .docx 格式的 Word 文档（旧版 .doc 请先另存为 .docx）');
  }
  let mammoth;
  try {
    mammoth = (await import('mammoth')).default;
  } catch {
    throw new Error('加载 Word 解析器失败');
  }
  let result;
  try {
    const arrayBuffer = await file.arrayBuffer();
    const input = { arrayBuffer };
    // Node 环境（单测）下 mammoth 走 node 版 unzip，只认 buffer；浏览器里没有 Buffer
    if (typeof Buffer !== 'undefined') input.buffer = Buffer.from(arrayBuffer);
    result = await mammoth.extractRawText(input);
  } catch (err) {
    throw new Error(`解析 Word 文档失败：${err?.message || '文件可能已损坏'}`);
  }
  const text = String(result?.value || '').replace(/\r\n?/g, '\n');
  if (!text.trim()) {
    throw new Error('文档中没有可读取的文字（可能是扫描图片版 Word）');
  }
  return text;
}

// ---------------- 读取 .pdf（文字层；扫描图片版读不了） ----------------

export async function readPdfPages(file) {
  if (!file) throw new Error('请选择文件');
  let pdfjsLib;
  let workerUrl;
  try {
    pdfjsLib = await import('pdfjs-dist');
    workerUrl = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  } catch {
    throw new Error('加载 PDF 解析器失败');
  }
  pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

  let pdf;
  try {
    const data = new Uint8Array(await file.arrayBuffer());
    pdf = await pdfjsLib.getDocument({ data }).promise;
  } catch (err) {
    throw new Error(`解析 PDF 失败：${err?.message || '文件可能已损坏'}`);
  }

  const pages = [];
  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const tc = await page.getTextContent();
    // 按 y 坐标把文字项聚成行（y 变了就换行），便于后面按行识别标题/题号
    const lines = [];
    let lastY = null;
    let line = '';
    for (const it of tc.items) {
      const y = Math.round(Number(it.transform && it.transform[5]) || 0);
      if (lastY !== null && Math.abs(y - lastY) > 2) {
        if (line.trim()) lines.push(line.trim());
        line = '';
      }
      line += it.str || '';
      lastY = y;
    }
    if (line.trim()) lines.push(line.trim());
    // 部分 PDF 会把「一/二/三…」抽成康熙部首字符（如 ⼀ U+2F00），NFKC 归一化回正常汉字
    pages.push(lines.join('\n').normalize('NFKC'));
  }

  if (!pages.join('').trim()) {
    throw new Error('未能从 PDF 中提取到文字：可能是扫描件或图片版 PDF（无法本地识别，请换成电子版或手动整理）');
  }
  return pages;
}

/** 统一入口：按后缀分发 .docx / .pdf → { format, text, pageTexts } */
export async function readDocumentFile(file) {
  if (!file) throw new Error('请选择文件');
  const name = String(file.name || '').toLowerCase();
  if (name.endsWith('.docx')) {
    const text = await readDocxText(file);
    return { format: 'docx', text, pageTexts: null };
  }
  if (name.endsWith('.pdf')) {
    const pageTexts = await readPdfPages(file);
    return { format: 'pdf', text: pageTexts.join('\n'), pageTexts };
  }
  throw new Error('仅支持 .docx / .pdf 文档（旧版 .doc 请先另存为 .docx；扫描图片版 PDF 无法提取文字）');
}

// ---------------- 工具 ----------------

function cleanLine(s) {
  return String(s ?? '').replace(/　/g, ' ').replace(/[ \t]+/g, ' ').trim();
}

function stripOrdinal(name) {
  return String(name || '')
    .replace(/^第\s*[一二三四五六七八九十百\d]+\s*[章节篇讲单元部分]\s*[、.．:：]?\s*/, '')
    .replace(/^[一二三四五六七八九十]+\s*[、.．]\s*/, '')
    .replace(/^\d+(?:\.\d+)*\s*[、.．:：]?\s*/, '')
    .replace(/^[（(][一二三四五六七八九十\d]+[)）]\s*/, '')
    .trim();
}

function keywordsFromName(name) {
  const cleaned = stripOrdinal(name);
  const parts = cleaned
    .split(/[、，,;；:：\s]+|与|和|及|的/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2);
  return [...new Set([cleaned, ...parts].filter((s) => s && s.length >= 2))];
}

// ---------------- ① 知识点文档 → 知识库 topics ----------------

const RE_L1 = [
  /^第\s*[一二三四五六七八九十百\d]+\s*[章篇讲单元部分]/,
  /^[一二三四五六七八九十]+\s*[、.．]/
];
const RE_L2 = [
  /^\d+\.\d+/, // 1.1 / 2.3.1
  /^第\s*[一二三四五六七八九十百\d]+\s*节/,
  /^[（(][一二三四五六七八九十]+[)）]/,
  /^[（(]\d+[)）]/
];

export function parseTopicsFromText(text) {
  const lines = String(text || '').split(/\n+/).map(cleanLine).filter(Boolean);
  const warnings = [];
  const topics = [];
  let rootSeq = 0;
  let childSeq = 0;
  let root = null;

  const isL1 = (line) => line.length <= 40 && RE_L1.some((re) => re.test(line));
  const isL2 = (line) => line.length <= 40 && RE_L2.some((re) => re.test(line));

  for (const line of lines) {
    if (isL1(line)) {
      rootSeq += 1;
      root = {
        id: `top_${rootSeq}`,
        parentId: null,
        name: line,
        order: rootSeq,
        keywords: keywordsFromName(line)
      };
      topics.push(root);
      continue;
    }
    if (root && isL2(line)) {
      childSeq += 1;
      topics.push({
        id: `sec_${childSeq}`,
        parentId: root.id,
        name: line,
        order: 100 + childSeq,
        keywords: keywordsFromName(line)
      });
    }
  }

  // 兜底：没有「第X章 / 一、」级别标题时，把文档里的短行当作一级知识点
  if (rootSeq === 0) {
    const candidates = lines.filter((l) => l.length >= 2 && l.length <= 24).slice(0, 10);
    candidates.forEach((line) => {
      rootSeq += 1;
      topics.push({
        id: `top_${rootSeq}`,
        parentId: null,
        name: line,
        order: rootSeq,
        keywords: keywordsFromName(line)
      });
    });
    if (rootSeq > 0) warnings.push('未识别到「第X章 / 一、」级别标题，已把文档中的短行作为一级知识点，请检查解析结果');
  }

  if (!topics.length) {
    throw new Error('未能从知识点文档中识别出知识结构（支持「第一章 …」「一、…」「1.1 …」等标题格式）');
  }

  // 一级知识点的 keywords 并入其二级子节点（提升题目归类 / 重点分析的命中率）
  const byId = new Map(topics.map((t) => [t.id, t]));
  for (const t of topics) {
    if (!t.parentId) continue;
    const parent = byId.get(t.parentId);
    if (parent) parent.keywords = [...new Set([...(parent.keywords || []), ...(t.keywords || [])])];
  }

  return { topics, warnings };
}

// ---------------- ② 考试试卷 → 题目 + 归类 + examPaper（权重输入） ----------------

const SECTION_RE = /^[一二三四五六七八九十]+\s*[、.．]\s*.*(选择|填空|判断|计算|解答|简答|证明|应用|综合|单项选择|多项选择)/;
const Q_START_RE = /^(?:第\s*)?(\d{1,3})\s*[、.．)）]\s*(.*)$/;

export function parseExamPaperFromText(text, topics, { title = '导入试卷' } = {}) {
  const lines = String(text || '').split(/\n+/).map(cleanLine).filter(Boolean);
  const questions = [];
  let current = null;
  let lastNum = 0;

  const flush = () => {
    if (current && current.text.trim().length >= 3) questions.push(current);
    current = null;
  };

  for (const line of lines) {
    if (SECTION_RE.test(line)) {
      flush();
      lastNum = 0;
      continue;
    }
    const m = line.match(Q_START_RE);
    if (m) {
      const num = Number(m[1]);
      // 只把「题号递增」的行当新题；不大于上一题号的行视为题内小问 / 正文
      if (num > lastNum) {
        flush();
        current = { num, text: (m[2] || '').trim() };
        lastNum = num;
        continue;
      }
    }
    if (current) current.text = `${current.text} ${line}`.trim();
  }
  flush();

  if (!questions.length) {
    throw new Error('未能从考试试卷中识别出题目（支持「1. …」「1、…」「1）…」等题号格式）');
  }

  const rootTopics = (topics || []).filter((t) => !t.parentId);
  const rootOf = buildRootMapper(topics || []);
  const rootName = new Map(rootTopics.map((t) => [t.id, t.name]));

  const classified = questions.map((q) => {
    let best = null;
    for (const t of topics || []) {
      let score = 0;
      for (const kw of t.keywords || []) {
        score += countOccurrences(q.text, kw) * (kw.length >= 2 ? 2 : 1);
      }
      if (score > 0 && (!best || score > best.score)) {
        best = { topicId: t.id, rootId: rootOf(t.id), score };
      }
    }
    return {
      ...q,
      topicId: best ? best.topicId : null,
      rootId: best ? best.rootId : null,
      rootName: best ? rootName.get(best.rootId) : null
    };
  });

  const matched = classified.filter((q) => q.rootId);
  const counts = new Map(rootTopics.map((t) => [t.id, 0]));
  for (const q of matched) counts.set(q.rootId, (counts.get(q.rootId) || 0) + 1);

  const examPaper = {
    id: 'exam_imported',
    title,
    items: matched.map((q) => ({ topicId: q.topicId }))
  };

  return {
    examPaper,
    questions: classified,
    stats: {
      questionCount: classified.length,
      classifiedCount: matched.length,
      unclassifiedCount: classified.length - matched.length,
      perTopic: rootTopics.map((t) => ({ topicId: t.id, topicName: t.name, count: counts.get(t.id) || 0 }))
    }
  };
}

// ---------------- ③ 复习文档 → 重点分析（关键词命中 + 重点度） ----------------

export function chunkToPages(text, size = 1500) {
  const paragraphs = String(text || '').split(/\n+/).map(cleanLine).filter(Boolean);
  const pages = [];
  let buf = '';
  for (const p of paragraphs) {
    if (buf && buf.length + p.length + 1 > size) {
      pages.push(buf);
      buf = '';
    }
    buf = buf ? `${buf}\n${p}` : p;
  }
  if (buf) pages.push(buf);
  return pages.length ? pages : [''];
}

export function parseReviewDoc(text, topics, { title = '复习文档', pageTexts: providedPages = null } = {}) {
  // PDF 有真实分页就直接用；docx 没有页码则按约 1500 字切页估算
  const pageTexts = Array.isArray(providedPages) && providedPages.length
    ? providedPages
    : chunkToPages(text);
  const rootTopics = (topics || []).filter((t) => !t.parentId);
  const focusItems = analyzeFocus({ pageTexts, title, topics: rootTopics });
  return {
    pageCount: pageTexts.length,
    charCount: String(text || '').replace(/\s+/g, '').length,
    focusItems
  };
}
