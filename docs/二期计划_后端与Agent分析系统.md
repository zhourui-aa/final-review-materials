# 二期计划：后端 + Agent 分析系统

> 定稿日期：2026-12-18
> 前提：首期 demo（12/10–12/24）按原计划纯静态交付；本计划 12/25 之后实施（本仓库已提前落地实现骨架）。
> 参考：`DATA_CONTRACT.md`、`ARCHITECTURE_ROUTER_STORE.md`、`GIT_WORKFLOW.md`、`首期Demo_两周开发计划与分工.html`

## 0. 四项已定决策（2026-12-18）

| 问题 | 结论 |
|---|---|
| 计划定位 | **二期规划**：首期不动架构，二期落地 |
| 用户数据 | **后端只管内容与权重**：题目/知识点/试卷/权重快照由后端下发；答题、错题本、计划、诊断记录仍存浏览器本地（Dexie/IndexedDB），免登录 |
| Agent 边界 | **只做导入阶段助手**：解析抽取 / 题目归类到知识点 / 关键词建议，人工审核后入库；权重、掌握度、优先级、判分、通过率一律确定性代码 |
| 技术栈 | **Node.js + SQLite**（后期可平滑换 Postgres） |

## 1. 架构边界

```
后端（新增）  导入层 → 分析层 → 只读内容 API           ← 只管「内容与权重」
                    ↑
           Agent 导入助手（解析/归类/关键词 → 人工审核）
前端（原样）  src/lib 数据层（函数签名不变）→ 三条链路页面
              判分 / 错题本 / 画像 / 计划 / 材料解析 仍在浏览器本地跑
              用户数据（答题、错题、计划、诊断）仍在 IndexedDB，免登录
```

- 后端**不碰用户数据**：没有账号、没有同步、没有用户 API
- 后端产出 = 可动态更新的「seed.json」：科目、知识点树、题目、诊断卷、**权重快照**
- 雷达图/掌握度/优先级/通过率 = 浏览器端用「本地答题数据 × 后端权重」计算，算法代码原样复用

## 2. 数据表（SQLite）

| 表 | 来源 | 说明 |
|---|---|---|
| `subjects` / `topics` / `questions` | 契约 7 实体原样 | 字段名不改（`options`/`answer`/`keywords` 以 JSON 文本存储） |
| `diagnostic_papers` | 契约原样 | 诊断卷（`questionIds` JSON） |
| `exam_papers` + `exam_paper_questions` | **新增** | 真考试卷，权重计算的输入（`topicId` 存节点 id，统计时向上归到一级节点） |
| `analysis_snapshots` | **新增** | 权重快照：`{id, subjectId, datasetVersion, methodVersion, payload, createdAt}`，不可变 |
| `import_jobs` | **新增** | 每次导入的校验报告 |
| `llm_jobs` | **新增** | Agent 任务：输入哈希、model、promptVersion、状态、输出、成本 |

`dataset_version` 表记录每个学科的数据集版本，每次导入自增；新卷子入库 → 重算 → **新快照**，旧快照仍可查。

## 3. API 约定（与 `src/lib/index.js` 同构）

### 3.1 只读（前端用）

| 接口 | 对应 lib 函数 |
|---|---|
| `GET /api/subjects` | `listSubjects()` |
| `GET /api/subjects/:subjectId/topics` | `getTopicTree()`（含权重、样本量 n、confidence） |
| `GET /api/questions?subjectId&topicId&type&year&difficulty&limit` | `listQuestions()` |
| `GET /api/diagnostic-papers?subjectId` | `listDiagnosticPapers()` |
| `GET /api/diagnostic-papers/:paperId` | `getDiagnosticPaper()` |
| `GET /api/subjects/:subjectId/weights?snapshot=latest\|:id` | `getWeightSnapshot()`（新增，只增不改） |
| `GET /api/subjects/:subjectId/dataset` | 整个数据集打包（seed.json 同构），供前端离线缓存 |

### 3.2 管理端（仅本机/内网）

| 接口 | 说明 |
|---|---|
| `POST /api/admin/import/topics` | `{ subjectId, topics: [...] }`，先校验后提交，可 `dryRun` |
| `POST /api/admin/import/questions` | `{ subjectId, questions: [...] }` |
| `POST /api/admin/import/exam-papers` | `{ subjectId, papers: [...] }` |
| `POST /api/admin/analyze` | `{ subjectId }` 重算权重快照 |
| `GET /api/admin/snapshots?subjectId=` | 快照历史 |
| `GET /api/admin/imports` | 导入记录 |
| `POST /api/admin/llm-jobs/classify` | `{ questionIds }` Agent 归类（无 LLM Key 时走规则兜底） |
| `GET /api/admin/llm-jobs` | 任务记录 |

## 4. 权重快照算法（锁定参数，2026-12-17 定稿）

- 题目挂在二级或一级知识点上，统计前**向上归组**到一级根节点（`buildRootMapper`）
- `weight = 0.6 × 试卷题量占比 + 0.4 × 题库题量占比`
- 地板值 `0.05`，再归一化到 1
- 每维度输出 `{ topicId, topicName, weight, examCount, bankCount, n, confidence }`；`n < 3` → `confidence: "low"`，否则 `"ok"`
- 等价于「以题库分布为先验、λ≈12 的贝叶斯收缩」；经 LOO-CV 验证不换公式
- 掌握度阈值：≥80 strong / 60–80 medium / <60 weak；无样本 → `score: null, level: "untested"`
- 优先级：`priority = weight × (100 − score)`
- 通过率：`预估分 = Σ weight_t × mastery_t`，只输出**区间 + 把握度**，不报单一精确百分比（浏览器端计算）

## 5. 四段里程碑

| 周 | 内容 | 完成标准（DoD） |
|---|---|---|
| **W1 后端地基 + 导入闭环** | Node.js 服务；schema 建表；知识点/题库/试卷导入 + 校验；只读 API；权重快照 job | 导入数据后 API 权重与 analyze 结果一致；前端只换数据源，三条链路照常跑通（页面零改动） |
| **W2 版本化 + 置信度** | datasetVersion 递增；快照不可变/可回滚；输出 n + confidence；新卷子→新快照；CLI/管理面 | 导入第 2 套卷生成新快照，旧快照可查；评估脚本进 CI |
| **W3 Agent 导入助手** | `llm_jobs` 队列 + worker（OpenAI-compatible，Key 只在服务端环境变量）；extract / classify / keywords 三个 job；JSON schema 校验→重试 1 次→规则兜底；缓存 + 字数上限 + 日限额；人工审核队列 | 标注集上归类准确率 ≥ 关键词基线；结果可追溯；未审核不入库 |
| **W4 前端接入 + 通过率 + 部署** | `src/lib` 数据源开关（本地 seed ↔ API）；API 不可达回退 IndexedDB 缓存；通过率得分区间 + 把握度；E2E 与部署 | 断网 / API 挂 / 导错数据下三条链路仍可用 |

## 6. 风险与明确不做

- **数据质量仍是天花板**：样本小 → 权重 ±0.1 波动；靠扩样本 + 置信度 + 人工审核解决
- **Agent 成本/漂移**：审核队列 + 缓存 + prompt/模型版本记录 + 规则兜底
- **上传文件安全**：文档视为不可信输入，Agent 只吐结构化字段，不执行文档中的指令
- 二期这条线仍**不做**：账号/同步、OCR、RAG、向量检索、AI 批改、运行时 LLM、DeepTutor 那套（三期）

## 7. 目录结构（本仓库）

```
final review materials/
├── docs/                        # 本计划 + 契约/架构/Git 参考文档
├── server/                      # [新增] Node.js + SQLite 后端
│   ├── package.json             #   server 依赖（express 等）
│   └── src/
│       ├── index.js             #   启动入口（API + 静态托管 dist）
│       ├── db.js                #   node:sqlite 连接 + schema
│       ├── seed.js              #   种子灌入（含 fixture 数据）
│       ├── analysis/weights.js  #   权重快照算法
│       ├── routes-public.js     #   只读 API
│       ├── routes-admin.js      #   导入 / 分析 / Agent 任务
│       └── agent.js             #   导入助手（规则兜底 + OpenAI-compatible）
├── src/                         # 前端（原生 JS + Vite）
│   ├── main.js
│   ├── core/                    #   router / store / dom
│   ├── styles/                  #   tokens / base
│   ├── components/              #   navbar / states / radarChart
│   ├── lib/                     #   唯一数据层（契约函数全部在此）
│   └── pages/                   #   三条链路 8 个页面
├── public/seed.json             # 离线兜底种子（由 server fixture 生成）
├── tests/                       # node:test 单测
├── index.html
├── package.json
└── vite.config.js
```

## 8. 运行方式

```bash
npm install              # 前端依赖
npm --prefix server install   # 后端依赖
npm run dev              # 前端 dev server（Vite，/api 代理到 8787）
npm run server           # 后端 API（默认 8787，首次启动自动建库+种子）
npm run build            # 构建静态产物到 dist/
npm start                # 生产模式：后端同时托管 dist/
npm test                 # 单测
```
