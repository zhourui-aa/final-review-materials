# 学科复习（期末复习产品）

> 对应《二期计划_后端与Agent分析系统》：后端只管「内容与权重」，前端沿用契约函数与三条主链路。

## 快速开始

```bash
# 0) 一次性安装依赖
npm install
npm --prefix server install

# 1) 启动后端（首次启动自动建库 + 灌入种子数据 + 生成权重快照）
npm run server          # http://localhost:8787

# 2) 开发前端（Vite，/api 自动代理到 8787）
npm run dev             # http://localhost:5173

# 3) 生产模式：先构建，再由后端同时托管静态产物
npm run build && npm start   # http://localhost:8787

# 4) 单元测试
npm test
```

> 后端不可用时的离线兜底：前端会自动回退到 IndexedDB 缓存或 `public/seed.json`。

## 模式（已对齐二期四项决策）

| 项 | 结论 |
|---|---|
| 定位 | 二期规划：首期 demo 架构不动，此仓库提前落地后端 + Agent 分析骨架 |
| 用户数据 | 后端只管内容与权重；答题记录 / 错题本 / 诊断记录 / 计划 / 资料解析全部留在浏览器 IndexedDB（Dexie），免登录 |
| Agent 边界 | 只做导入阶段助手（题目归类 → 规则兜底 / OpenAI-compatible 可选），不参与权重/掌握度/优先级/判分/通过率 |
| 技术栈 | 后端：Node.js（Express）+ SQLite（Node 24 内置 `node:sqlite`）；前端：原生 JS + Vite |

## 目录结构

```
docs/                         二期计划 + 数据契约 / 架构 / Git 规范参考
engine/                       ★ G2 算法核心交付物：掌握度引擎（纯 JS，无依赖，独立可交付）
  index.js                    buildModel / assessMastery / computeWeights / computePassEstimate ...
  constants.js                锁定参数（0.6/0.4、地板 0.05、阈值 80/60、难度权重 1/2/3）
  grade.js                    5 种题型判分
  tree.js                     知识点树：一级/二级、向上归组
  weights.js                  知识点权重（0.6×试卷 + 0.4×题库）
  model.js                    buildModel：知识库 + 题库 + 考试题 → 静态权重模型
  mastery.js                  assessMastery：模型 + 作答证据 → 掌握度报告
  passEstimate.js             通过率区间 + 把握度
  cli.js                      命令行：JSON 进 → JSON 出（node engine/cli.js engine/sample-input.json）
  sample-input.json           示例输入（微积分一 + 模拟学生 30 题作答）
  README.md                   算法说明（三输入 → 模型 → 掌握度）
server/                       后端
  src/index.js                启动入口（API + 托管 dist/）
  src/db.js                   SQLite 连接 + schema（契约 7 实体 + exam_papers / analysis_snapshots / import_jobs / llm_jobs / dataset_versions）
  src/fixture.js              种子数据：微积分一 5 个一级 + 21 个二级知识点、30 题、2 套诊断卷、2 套示例考试卷
  src/seed.js                 幂等种子灌入
  src/analysis/weights.js     权重纯函数：0.6×试卷 + 0.4×题库、地板 0.05、归一化、向上归组
  src/analysis/snapshot.js    版本化权重快照（不可变，回写 topics.weight）
  src/importer.js             导入校验（dryRun）+ 入库 + datasetVersion 自增 + 自动重算快照
  src/agent.js                导入助手：题目归类（LLM 可选，无 Key 走规则兜底），记录 llm_jobs
  src/routes-public.js        只读 API（与 src/lib/index.js 同构）
  src/routes-admin.js         管理端：导入 / 分析 / 快照 / 导入记录 / Agent 任务
src/
  main.js                     简化版入口：只有 2 个算法演示页（#/weights、#/mastery）
  core/                       router.js / store.js / dom.js
  styles/                     tokens.css / base.css（375px 不塌）
  components/                 navbar.js（2 个链接）/ states.js / radarChart.js（手写 SVG）
  pages/
    weights.js                权重模型：知识库 + 题库 + 考试题 → 权重表 + 权重雷达 + 知识库结构
    mastery.js                掌握度画像：模拟作答滑块 → 雷达 / 掌握度表 / 优先级 / 通过率区间
  lib/
    engineDataset.js          加载三输入（后端 API → seed.json 兜底）并缓存 buildModel 结果
    index.js                  原契约数据层出口（判分/错题本/诊断/计划/资料/兜底/演示包，均保留并单测）
    rules.js / content.js / practiceApi.js / diagnosticApi.js / materialApi.js / llmApi.js / demoPackageApi.js
public/seed.json              离线兜底种子（npm run seed 生成：node scripts/build-public-seed.js）
tests/                        node:test 单测（engine.test.mjs + rules.test.mjs + lib.flow.test.mjs）
```

## 前端三个算法演示页

| 路由 | 内容 | 对应引擎函数 |
|---|---|---|
| `#/weights` | 三输入 → 权重表（试卷/题库题数、权重、置信度）+ 权重雷达 + 知识库树 | `engine.buildModel()` |
| `#/mastery` | 拖各知识点正确率 → 生成作答证据 → 雷达 / 掌握度表 / 优先级 / 通过率区间 | `engine.buildModel()` + `engine.assessMastery()` |
| `#/import` | 上传三份文档（.docx / .pdf）：知识点文档 → 知识库、考试试卷 → 拆题归类 → 权重、复习文档 → 重点分析；生成结果应用到前两页；可一键恢复默认数据 | `src/lib/docImport.js` + `engine.buildModel()` |

> 其余练习/错题本/诊断/计划/上传/设置页面已撤掉——前端只负责演示 G2 算法模块。

### 文档导入（`src/lib/docImport.js`）

- **读取**：`.docx` → mammoth 抽纯文本；`.pdf` → pdfjs-dist（浏览器内）按页抽文字层、按 y 坐标聚行，`normalize('NFKC')` 修正康熙部首字符（如 `⼀`→`一`）
- **知识点文档**：识别 `第X章 / 一、` 一级标题、`X.Y / 第X节 / （一）` 二级标题 → 生成 `topics`（一级/二级 + keywords 从名称拆词并向下合并）；无标题时用短行兜底
- **考试试卷**：按题号递增拆题（支持 `1. / 1、/ 1）`，忽略题内小问；`一、选择题` 等大题头会重置题号）→ 用关键词命中归类到知识点 → 生成 `examPapers`（权重输入）；未归类题目单独计数
- **复习文档**：PDF 用**真实页码**，docx 按约 1500 字切页估算 → `analyzeFocus` 关键词命中 × 位置加权 → 重点度 0-100 / 来源页 / snippet
- 解析结果保存在 localStorage（`mastery_imported_dataset`），`#/weights`、`#/mastery` 优先读它；`#/import` 可「恢复默认数据」回到后端 dataset / seed
- 仅支持 `.docx` / `.pdf`（旧版 `.doc` 请另存）；**扫描图片版 PDF 无文字层，无法提取**（会给出错误提示）；无题库时权重退化为试卷分布占比

## API 摘要

只读（前端消费，与 `src/lib/index.js` 同构）：

| 接口 | 对应函数 |
|---|---|
| `GET /api/subjects` | `listSubjects()` |
| `GET /api/subjects/:id/topics` | `getTopicTree()` |
| `GET /api/questions?subjectId&topicId&type&year&difficulty&limit` | `listQuestions()` |
| `GET /api/diagnostic-papers?subjectId`、`/api/diagnostic-papers/:paperId` | 诊断卷两个函数 |
| `GET /api/subjects/:id/weights?snapshot=latest\|:id` | `getWeightSnapshot()`（新增，只增不改） |
| `GET /api/subjects/:id/dataset` | 整个数据集打包（前端离线缓存用） |

管理端（`/api/admin/...`）：

- `POST /import/topics`、`/import/questions`、`/import/exam-papers` — 支持 `dryRun`；成功后 `datasetVersion` 自增并**自动重算权重快照**
- `POST /analyze` — 手动重算；`GET /snapshots`、`GET /imports` — 快照历史与导入记录
- `POST /llm-jobs/classify` — Agent 归类（设置 `OPENAI_API_KEY` 走 LLM，否则规则兜底；结果存 `llm_jobs`，不自动入库）
- `GET /llm-jobs`

## 算法核心：掌握度引擎（`engine/`）

> 职责边界：**算法部分才是 G2 的交付物**，站点页面与后端只是演示外壳。

```js
import { buildModel, assessMastery } from './engine/index.js';

// 知识库 + 题库 + 考试题目 → 静态权重模型（可缓存）
const model = buildModel({ topics, questions, examPapers });
// 作答证据 → 掌握度报告（雷达 / 掌握度 / 优先级 / 通过率区间）
const report = assessMastery(model, answers, { targetScore: 85 });
```

```bash
node engine/cli.js engine/sample-input.json --target 85   # JSON 进 JSON 出，独立演示
```

- 输入：`topics`（知识点树）、`questions`（题库）、`examPapers`（考试题目分布）、`answers`（作答证据：题目/对错/难度/时间）
- 输出：`topicMastery[]`（score/level/confidence）、`radar`（五维）、`priority[]`（weight×(100−score)）、`passEstimate`（区间+把握度）
- 掌握度口径：难度加权（1/2/3 → 1/2/3）、同题默认取最近一次、阈值 80/60、无样本 untested、可选记忆衰减
- 纯函数、无 DOM/DB 依赖、确定性可复现；后端权重计算与前端 `rules.js` 均复用本引擎（唯一实现）
- 详见 [`engine/README.md`](engine/README.md)

## 已锁定的算法参数（2026-12-17 定稿）

- 权重：`weight = 0.6 × 试卷占比 + 0.4 × 题库占比`，地板 0.05，归一化到 1（含样本量 n，n<3 标 `confidence: low`）
- 掌握度阈值：≥80 strong / 60–80 medium / <60 weak；无样本 → `score: null, level: untested`
- 优先级：`priority = weight × (100 − score)`
- 通过率：`预估分 = Σ weight×mastery` → 输出得分区间 + 把握度，不报单一精确百分比
- 重点分析：关键词命中 + 标题 ×5 加权，按页数归一化，确定性可复现

## 种子数据说明

- 知识点树与权重分布参考真实数据（微积分一）；**题目为演示用示例题**（30 道，带解析），正式内容由 G1 按 `docs/DATA_CONTRACT.md` 的 JSON 模板经 `POST /api/admin/import/questions` 导入替换
- 首次启动（`server/data/review.db` 不存在）自动灌入；删除该文件即可重置后端数据

## 算法模块验收路径

1. `#/weights`：看到 5 个一级知识点的权重（0.6×试卷 + 0.4×题库）、权重雷达、置信度与知识库结构
2. `#/mastery`：默认模拟作答 → 雷达 / 掌握度表（难度加权，score/level/confidence）/ 复习优先级 / 通过率区间；拖动任意知识点正确率滑块，结果实时联动
3. 命令行：`node engine/cli.js engine/sample-input.json --target 85`（JSON 进 → JSON 出）
4. `npm test`：25 条单测全绿
