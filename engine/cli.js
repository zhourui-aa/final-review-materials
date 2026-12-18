#!/usr/bin/env node
// 掌握度引擎 CLI：读一份 JSON（知识库 + 题库 + 考试题 + 作答证据）→ 输出 JSON（权重模型 + 掌握度报告）
//
// 用法：
//   node engine/cli.js engine/sample-input.json
//   node engine/cli.js engine/sample-input.json --target 85 --out report.json
//   cat input.json | node engine/cli.js - --target 60
//
// 选项：
//   --target <n>       及格线 / 目标分（默认取 input.targetScore，否则 60）
//   --half-life <days> 可选：记忆衰减半衰期（天）
//   --now <iso>        与 --half-life 配套的当前时间（保证可复现）
//   --out <path>       写入文件（默认输出到 stdout）
import fs from 'node:fs';
import { buildModel, assessMastery } from './index.js';

async function readStdin() {
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  return Buffer.concat(chunks).toString('utf8');
}

async function main() {
  const args = process.argv.slice(2);
  let inputPath = null;
  const opts = {};

  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--target') opts.targetScore = Number(args[++i]);
    else if (a === '--half-life') opts.halfLifeDays = Number(args[++i]);
    else if (a === '--now') opts.now = args[++i];
    else if (a === '--out') opts.out = args[++i];
    else if (!a.startsWith('--') && inputPath === null) inputPath = a;
  }

  const raw = inputPath && inputPath !== '-'
    ? fs.readFileSync(inputPath, 'utf8')
    : await readStdin();

  let input;
  try {
    input = JSON.parse(raw);
  } catch (err) {
    console.error('输入不是合法 JSON:', err.message);
    process.exit(1);
  }

  const model = buildModel({
    topics: input.topics || [],
    questions: input.questions || [],
    examPapers: input.examPapers || [],
    examItems: input.examItems || []
  });

  const report = assessMastery(model, input.answers || [], {
    targetScore: opts.targetScore ?? Number(input.targetScore) ?? 60,
    halfLifeDays: opts.halfLifeDays ?? null,
    now: opts.now || new Date(),
    dedupe: input.dedupe || 'latest'
  });

  const output = {
    model: {
      engineVersion: model.engineVersion,
      totals: model.totals,
      rootTopics: model.rootTopics,
      weights: model.weights
    },
    mastery: report
  };

  const text = JSON.stringify(output, null, 2);
  if (opts.out) {
    fs.writeFileSync(opts.out, text, 'utf8');
    console.log(`已写入 ${opts.out}`);
  } else {
    console.log(text);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
