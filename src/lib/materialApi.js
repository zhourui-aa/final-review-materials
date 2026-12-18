// 链路 C：本地资料解析 + 重点分析规则引擎（确定性可复现）
import { db, uid } from './db.js';
import { analyzeFocus } from './rules.js';
import { getTopicTree } from './content.js';
import { SAMPLE_MATERIALS } from './sampleMaterials.js';

const SUPPORTED = ['pdf', 'docx', 'pptx', 'csv', 'txt', 'md'];

function extOf(name) {
  const s = String(name || '').toLowerCase();
  const i = s.lastIndexOf('.');
  return i >= 0 ? s.slice(i + 1) : '';
}

function decodeXmlEntities(s) {
  return String(s)
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&amp;/g, '&');
}

async function readPdf(file) {
  const pdfjsLib = await import('pdfjs-dist');
  const workerUrl = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;
  const data = new Uint8Array(await file.arrayBuffer());
  const pdf = await pdfjsLib.getDocument({ data }).promise;
  const pageTexts = [];
  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const tc = await page.getTextContent();
    pageTexts.push(tc.items.map((it) => it.str || '').join(''));
  }
  return pageTexts;
}

async function readPptx(file) {
  const JSZip = (await import('jszip')).default;
  const zip = await JSZip.loadAsync(file);
  const slideNames = Object.keys(zip.files)
    .filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))
    .sort((a, b) => {
      const na = Number(a.match(/slide(\d+)\.xml/)[1]);
      const nb = Number(b.match(/slide(\d+)\.xml/)[1]);
      return na - nb;
    });
  if (!slideNames.length) throw new Error('未在 PPTX 中找到幻灯片内容');
  const pageTexts = [];
  for (const name of slideNames) {
    const xml = await zip.file(name).async('string');
    const texts = [];
    const re = /<a:t[^>]*>([\s\S]*?)<\/a:t>/g;
    let m;
    while ((m = re.exec(xml))) texts.push(m[1]);
    pageTexts.push(decodeXmlEntities(texts.join(' ')));
  }
  return pageTexts;
}

async function readDocx(file) {
  const mammoth = (await import('mammoth')).default;
  const { value } = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
  return [String(value || '')];
}

async function readCsv(file) {
  const Papa = (await import('papaparse')).default;
  const text = await file.text();
  const parsed = Papa.parse(text, { skipEmptyLines: true });
  return [parsed.data.map((row) => (Array.isArray(row) ? row.join(' ') : String(row))).join('\n')];
}

/**
 * 解析并分析一份资料。
 * @param {{file?: File, rawText?: string, title?: string, subjectId?: string}} input
 * @returns {Promise<object>} Material（含 focusItems）
 */
export async function parseAndAnalyzeMaterial({ file, rawText, title, subjectId } = {}) {
  let pageTexts;
  let format;
  let docTitle = title || '';

  if (rawText && String(rawText).trim()) {
    pageTexts = [String(rawText)];
    format = 'txt';
    if (!docTitle) docTitle = '粘贴文本';
  } else if (file) {
    const ext = extOf(file.name);
    if (!SUPPORTED.includes(ext)) {
      throw new Error('不支持的文件格式：仅支持 PDF、DOCX、PPTX、CSV、TXT，或使用下方「手动粘贴文本」入口');
    }
    format = ext === 'md' ? 'txt' : ext;
    docTitle = docTitle || file.name;
    try {
      if (format === 'pdf') pageTexts = await readPdf(file);
      else if (format === 'pptx') pageTexts = await readPptx(file);
      else if (format === 'docx') pageTexts = await readDocx(file);
      else if (format === 'csv') pageTexts = await readCsv(file);
      else pageTexts = [await file.text()];
    } catch (err) {
      throw new Error(`解析失败：${err?.message || '文件可能已损坏或格式异常'}。可改用「手动粘贴文本」入口`);
    }
  } else {
    throw new Error('请选择一个文件，或在下方手动粘贴文本');
  }

  const fullText = pageTexts.join('\n');
  if (!fullText.trim()) {
    throw new Error('未能从文件中提取到文字，可能是扫描件或图片型文件。请改用「手动粘贴文本」入口');
  }

  let sid = subjectId;
  if (!sid) {
    const subs = await db.subjects.toArray();
    sid = subs.find((s) => s.status === 'active')?.id || subs[0]?.id || 'subj_calculus1';
  }
  const topics = await getTopicTree(sid);
  const rootTopics = topics.filter((t) => !t.parentId).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

  const focusItems = analyzeFocus({ pageTexts, title: docTitle, topics: rootTopics });

  const material = {
    id: uid('mat'),
    subjectId: sid,
    title: docTitle || '未命名资料',
    format,
    pageCount: pageTexts.length,
    charCount: fullText.replace(/\s+/g, '').length,
    uploadedAt: new Date().toISOString(),
    focusItems
  };
  await db.materials.put(material);
  return material;
}

export async function listMaterials(subjectId) {
  const uploaded = await db.materials.toArray();
  let all = [...SAMPLE_MATERIALS, ...uploaded];
  if (subjectId) all = all.filter((m) => m.subjectId === subjectId);
  all.sort((a, b) => String(b.uploadedAt || '').localeCompare(String(a.uploadedAt || '')));
  return all;
}

export async function getMaterialFocus(materialId) {
  const local = await db.materials.get(materialId);
  if (local) return local;
  return SAMPLE_MATERIALS.find((m) => m.id === materialId) || null;
}
