import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import {
  readDocxText, readDocumentFile, parseTopicsFromText, parseExamPaperFromText, parseReviewDoc, chunkToPages
} from '../src/lib/docImport.js';
import { buildModel, assessMastery } from '../engine/index.js';

const topicText = `第一章 函数与极限
第一节 函数的概念
函数的定义域
第二章 导数与微分
2.1 导数的概念
2.2 求导法则
第三章 不定积分
3.1 不定积分的概念
3.2 换元积分法`;

const examText = `一、选择题
1. 求极限 lim(x→0) sin x / x 的值（ ）
A. 0  B. 1
2. 函数 y=ln x 的定义域是（ ）
A. x>0  B. x<0
二、计算题
1、求 y = sin x 的导数。
2、求不定积分 ∫ x dx 的值。
3、这是一道完全无关的杂题。`;

test('parseTopicsFromText: 章/节/编号层级 → 一级 + 二级知识点', () => {
  const { topics, warnings } = parseTopicsFromText(topicText);
  const roots = topics.filter((t) => !t.parentId);
  const kids = topics.filter((t) => t.parentId);

  assert.equal(roots.length, 3);
  assert.equal(kids.length, 5);
  assert.deepEqual(warnings, []);

  assert.deepEqual(roots.map((r) => r.id), ['top_1', 'top_2', 'top_3']);
  assert.equal(roots[0].name, '第一章 函数与极限');

  // 二级归属
  const sec = topics.find((t) => t.name === '2.1 导数的概念');
  assert.equal(sec.parentId, 'top_2');

  // keywords：名称拆词 + 一级并入二级关键词
  assert.ok(roots[0].keywords.includes('函数'));
  assert.ok(roots[0].keywords.includes('极限'));
  assert.ok(roots[1].keywords.includes('求导法则'));     // 来自二级 2.2
  assert.ok(roots[2].keywords.includes('换元积分法')); // 来自二级 3.2
});

test('parseTopicsFromText: 无章节标题时用短行兜底；空文本抛错', () => {
  const flat = parseTopicsFromText('函数\n极限\n导数\n连续');
  assert.equal(flat.topics.filter((t) => !t.parentId).length, 4);
  assert.ok(flat.warnings.length === 1);

  assert.throws(() => parseTopicsFromText('   '), /未能从知识点文档/);
});

test('parseExamPaperFromText: 拆题 + 按关键词归类到知识点', () => {
  const { topics } = parseTopicsFromText(topicText);
  const res = parseExamPaperFromText(examText, topics, { title: '示例试卷' });

  assert.equal(res.stats.questionCount, 5);
  assert.equal(res.stats.classifiedCount, 4);
  assert.equal(res.stats.unclassifiedCount, 1);
  assert.equal(res.examPaper.items.length, 4);

  const byTopic = Object.fromEntries(res.stats.perTopic.map((p) => [p.topicId, p.count]));
  assert.equal(byTopic.top_1, 2); // 极限 + 函数
  assert.equal(byTopic.top_2, 1); // 导数
  assert.equal(byTopic.top_3, 1); // 不定积分

  // 题号递增才当新题：题内 "（1）" 这类小问不会被拆散
  const subText = '1. 计算题（共 2 小题）\n（1）求极限\n（2）求导数\n2. 第二题求导数';
  const res2 = parseExamPaperFromText(subText, topics);
  assert.equal(res2.stats.questionCount, 2);

  assert.throws(() => parseExamPaperFromText('没有题号的一段话。', topics), /未能从考试试卷/);
});

test('parseReviewDoc: 复习文档 → 重点分析（关键词命中/重点度/来源页）', () => {
  const { topics } = parseTopicsFromText(topicText);
  const review = [
    '第一章 函数与极限是重点，极限的计算要熟练，极限的存在准则。',
    '函数与极限的例题很多，极限与函数的关系。',
    '第二章 导数与微分的导数公式要背熟，导数的计算。',
    '第三章 不定积分：不定积分的基本概念与换元积分法。'
  ].join('\n');

  const res = parseReviewDoc(review, topics, { title: '复习讲义' });
  assert.ok(res.pageCount >= 1);
  assert.ok(res.charCount > 0);
  assert.ok(res.focusItems.length >= 2);

  const matched = res.focusItems.map((f) => f.matchedTopicId);
  assert.ok(matched.includes('top_1'));
  assert.ok(matched.includes('top_3'));

  for (const f of res.focusItems) {
    assert.ok(f.score >= 1 && f.score <= 100);
    assert.ok(f.hitCount > 0);
    assert.ok(Array.isArray(f.sourcePages) && f.sourcePages.length > 0);
    assert.ok(typeof f.snippet === 'string' && f.snippet.length > 0);
    assert.ok(f.matchedTopicName);
  }

  // 确定性
  assert.deepEqual(parseReviewDoc(review, topics, { title: '复习讲义' }), res);
});

test('chunkToPages: 按约 1500 字切页', () => {
  const paras = Array.from({ length: 10 }, (_, i) => `第${i + 1}段：` + '内容'.repeat(100)).join('\n');
  const pages = chunkToPages(paras, 1500);
  assert.ok(pages.length >= 2);
  assert.equal(chunkToPages('').length, 1);
});

test('parseReviewDoc: 传入真实分页（PDF）时 sourcePages 用真实页码', () => {
  const { topics } = parseTopicsFromText(topicText);
  const pages = [
    '第一章 函数与极限：极限的介绍。',
    '第二章 导数与微分：导数的计算。',
    '第三章 不定积分：换元积分法。'
  ];
  const res = parseReviewDoc(pages.join('\n'), topics, { title: 'PDF讲义', pageTexts: pages });
  assert.equal(res.pageCount, 3);

  const t1 = res.focusItems.find((f) => f.matchedTopicId === 'top_1');
  const t2 = res.focusItems.find((f) => f.matchedTopicId === 'top_2');
  const t3 = res.focusItems.find((f) => f.matchedTopicId === 'top_3');
  assert.deepEqual(t1.sourcePages, [1]);
  assert.deepEqual(t2.sourcePages, [2]);
  assert.deepEqual(t3.sourcePages, [3]);
});

test('readDocumentFile: 按后缀分发；不支持的格式报友好错误', async () => {
  await assert.rejects(readDocumentFile(new File(['x'], 'a.txt')), /仅支持 \.docx \/ \.pdf/);

  const buf = await makeDocx(topicText);
  const res = await readDocumentFile(new File([buf], '知识点.docx'));
  assert.equal(res.format, 'docx');
  assert.ok(res.text.includes('第一章 函数与极限'));
  assert.equal(res.pageTexts, null);
});

test('导入三件套 → buildModel 权重（无题库时退化为试卷分布）', () => {
  const { topics } = parseTopicsFromText(topicText);
  const { examPaper, stats } = parseExamPaperFromText(examText, topics);
  assert.equal(stats.classifiedCount, 4);

  const model = buildModel({ topics, questions: [], examPapers: [examPaper] });
  assert.equal(model.rootTopics.length, 3);

  const byId = Object.fromEntries(model.weights.map((w) => [w.topicId, w]));
  // 试卷归类：top_1=2, top_2=1, top_3=1（共 4）；无题库 → 权重 = 试卷分布
  assert.equal(byId.top_1.weight, 0.5);
  assert.equal(byId.top_2.weight, 0.25);
  assert.equal(byId.top_3.weight, 0.25);
  const sum = model.weights.reduce((a, w) => a + w.weight, 0);
  assert.equal(Math.round(sum * 1000) / 1000, 1);

  // 掌握度：无题库时用知识点维度作答
  const report = assessMastery(model, [
    { topicId: 'top_1', isCorrect: true },
    { topicId: 'top_1', isCorrect: true },
    { topicId: 'top_1', isCorrect: false },
    { topicId: 'top_3', isCorrect: true }
  ]);
  const m1 = report.topicMastery.find((m) => m.topicId === 'top_1');
  assert.equal(m1.score, 67);
  assert.equal(report.topicMastery.find((m) => m.topicId === 'top_2').level, 'untested');
  assert.equal(report.topicMastery.find((m) => m.topicId === 'top_3').score, 100);
});

// ---------- .docx 读取（JSZip 造一个最小 docx → mammoth 读文本） ----------

async function makeDocx(text) {
  const escXml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const zip = new JSZip();
  zip.file('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`);
  zip.folder('_rels').file('.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`);
  const paras = text.split('\n').map((l) => `<w:p><w:r><w:t xml:space="preserve">${escXml(l)}</w:t></w:r></w:p>`).join('');
  zip.folder('word').file('document.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${paras}</w:body></w:document>`);
  return zip.generateAsync({ type: 'nodebuffer' });
}

test('readDocxText: 读取 .docx 全文并解析知识点', async () => {
  const buf = await makeDocx(topicText);
  const file = new File([buf], '知识点.docx');
  const text = await readDocxText(file);
  assert.ok(text.includes('第一章 函数与极限'));

  const parsed = parseTopicsFromText(text);
  assert.equal(parsed.topics.filter((t) => !t.parentId).length, 3);
  assert.equal(parsed.topics.filter((t) => t.parentId).length, 5);
});

test('readDocxText: 非 .docx 与空文档给出友好错误', async () => {
  const f = new File(['x'], 'a.doc');
  await assert.rejects(readDocxText(f), /仅支持 \.docx/);

  const emptyBuf = await makeDocx('   ');
  await assert.rejects(readDocxText(new File([emptyBuf], 'empty.docx')), /没有可读取的文字/);
});
