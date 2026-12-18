# 掌握度引擎（mastery-engine）

> 本项目 **G2 算法部分** 的核心交付物：把「知识库 + 题库 + 考试题目」转成重要性权重模型，再结合学习者的作答证据，输出**掌握度画像**。
>
> 纯 JavaScript（ES Modules），无任何依赖、无 DOM / 数据库 / 框架依赖，浏览器与 Node 通吃；
> 全部为确定性计算（无随机数），相同输入永远相同输出。

## 一、它解决什么

```
输入（静态，三份数据）：
  ① 知识库    topics     知识点树：一级 = 五维雷达坐标轴，二级向上归组，keywords 备重点分析用
  ② 题库      questions  题目：topicId（挂哪个知识点）、difficulty（1/2/3）、type、answer
  ③ 考试题目  examPapers 历年卷/模拟卷题量分布：每道题（或每项）挂在哪个知识点
        │
        ▼  buildModel()
  静态模型：每个一级知识点的「权重 weight」（0–1，和为 1）
        │
        │  + 作答证据 answers：谁、答了哪题、对没对（直接给 isCorrect，或给 userAnswer 自动判分）、难度、时间
        ▼  assessMastery()
输出（动态，掌握度报告）：
  - overall         总题数 / 答对数 / 百分制得分
  - topicMastery[]  每个一级知识点：correct / total / score / level / confidence
  - radar           五维雷达数据（labels + values 0–1 + levels，顺序按 topic.order 固定）
  - priority[]      复习优先级（weight × (100 − score)，降序）
  - weakTopics / strongTopics
  - passEstimate    考试通过率：预估得分区间 + 把握度（不报单一精确百分比）
```

## 二、算法细节（参数已锁定）

### 1. 知识点权重（`buildModel` / `computeWeights`）

```
weight = 0.6 × 试卷题量占比 + 0.4 × 题库题量占比
地板值 0.05；再归一化到 1；二级知识点向上归组到一级根节点
```

- 为什么试卷占 0.6：往年卷最接近「实际考什么」；题库只是练习量
- 每维度输出 `{ topicId, topicName, weight, examCount, bankCount, n, confidence }`，`n < 3` 标 `confidence: 'low'`
- 等价于「以题库分布为先验、λ≈12 的贝叶斯收缩」，已在真实数据上做过 LOO-CV 对比，未换公式

### 2. 掌握度（`assessMastery`）

- **证据归一化**：每条作答 `{ questionId?, topicId?, difficulty?, isCorrect?, userAnswer?, createdAt? }`
  - 没给 `isCorrect` 时用 `userAnswer` + 该题 `type/answer` 自动判分（5 种题型）
  - 知识点通过 `questionId` 反查；二级知识点向上归到一级
- **同题去重**：默认 `dedupe: 'latest'` — 同一题多次作答只取**最后一次**（按传入顺序，后出现的覆盖前面的），防止刷旧题洗分；`dedupe: 'all'` 可关闭
- **难度加权**：`DIFFICULTY_WEIGHT = { 1: 1, 2: 2, 3: 3 }`
  ```
  score = round( Σ(答对题权重) / Σ(全部题权重) × 100 )
  ```
  同样是 50% 正确率，难题答对更多的得分更高
- **可选记忆衰减**：`options.halfLifeDays` + `options.now` → 权重 × 0.5^(距今天数 / 半衰期)；默认关闭保持纯确定性
- **等级阈值**：`score ≥ 80 → strong`，`60 ≤ score < 80 → medium`，`< 60 → weak`；没有作答样本 → `score: null, level: 'untested'`（比硬给 0 分诚实）
- **置信度**：按该维度去重后的作答数 n：`n < 3 → low`，`3 ≤ n < 6 → medium`，`n ≥ 6 → high`

### 3. 复习优先级

```
priority = weight × (100 − score)   （只对已测维度）降序
```

「又重要又薄弱」的最先复习。

### 4. 通过率区间（`computePassEstimate`）

```
预估分 = Σ weight_t × score_t / Σ weight_t   （仅已测维度）
误差传播（二项比例近似）→ 95% 区间 [low, high]
达到目标分的概率 ≈ 1 − Φ((target − 预估分) / SE)
```

输出 `{ predictedScore, low, high, confidence, targetScore, targetChance, sampleSize }`；
刻意不输出「通过率 73%」这种单一精确数字——样本量小时只会假装精确。

## 三、用法

### 程序内调用

```js
import { buildModel, assessMastery } from './engine/index.js';

// 1) 三输入 → 静态模型（可缓存，数据没变就不用重算）
const model = buildModel({ topics, questions, examPapers });

// 2) 作答证据 → 掌握度报告
const report = assessMastery(model, answers, { targetScore: 85 });

report.topicMastery;   // [{ topicId, topicName, weight, total, correct, score, level, confidence }]
report.radar;          // { labels: [5], values: [0–1|null], levels: [...] }
report.priority;       // [{ topicId, topicName, priority, ... }]
report.passEstimate;   // { predictedScore, low, high, confidence, targetChance, ... }
```

### CLI（答辩/演示用）

```bash
node engine/cli.js engine/sample-input.json --target 85
node engine/cli.js engine/sample-input.json --target 85 --out report.json
cat input.json | node engine/cli.js - --target 60 --half-life 15 --now 2026-12-18T00:00:00Z
```

`engine/sample-input.json` 由 `node scripts/build-engine-sample.js` 生成（微积分一 知识库 + 题库 + 2 套考试卷 + 模拟学生 30 题作答）。

## 四、与站点 / 后端的关系

- `server/src/analysis/weights.js` → 直接 re-export 本引擎的 `computeWeights`（唯一实现，不再重复写公式）
- `src/lib/rules.js` → 复用本引擎的 `gradeQuestion` / `buildRootMapper` / `computePassEstimate`
- 站点页面（练习/诊断/报告/计划…）和 `server/` 后端都只是**外壳**：它们消费 engine 的结果，算法以本目录为准

## 五、输入 JSON 约定（供前端/后端/其他同学对接）

```jsonc
{
  "topics": [
    { "id": "top_1", "parentId": null, "name": "函数与预备知识", "order": 1, "keywords": ["定义域"] },
    { "id": "sec_1", "parentId": "top_2", "name": "2.1 数列极限", "order": 100 }
  ],
  "questions": [
    { "id": "q_001", "topicId": "top_1", "difficulty": 1, "type": "single_choice", "answer": "A" }
  ],
  "examPapers": [
    { "id": "exam_2024", "title": "2024 期末卷", "items": [{ "questionId": "q_025", "topicId": "sec_19" }] }
  ],
  "answers": [
    { "questionId": "q_001", "userAnswer": "A", "createdAt": "2026-12-10T10:00:00.000Z" }
  ],
  "targetScore": 85
}
```

> `examPapers[].items[].topicId` 缺省时会用 `questionId` 对应的题目知识点自动补全。
> `answers` 也可以直接给 `isCorrect: true/false`（不传 `userAnswer`），用于不提供题目原文的场景。
