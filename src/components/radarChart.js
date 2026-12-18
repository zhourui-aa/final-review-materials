// 手写 SVG 五维雷达图（不引图表库）
import { escapeHtml } from '../core/dom.js';

/**
 * @param {object} opts
 * @param {string[]} opts.labels 坐标轴名称
 * @param {Array<{values:number[], fill:string, opacity?:number, strokeWidth?:number}>} opts.series 每条数据面（values 0~1）
 * @param {number} [opts.size]
 */
export function radarSVG({ labels, series = [], size = 320 }) {
  const n = labels.length;
  if (!n) return '';
  const cx = size / 2;
  const cy = size / 2;
  const R = size / 2 - 52;

  const pt = (i, r) => {
    const a = -Math.PI / 2 + (2 * Math.PI * i) / n;
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  };

  let s = `<svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" role="img" aria-label="掌握度雷达图">`;

  for (let ring = 1; ring <= 4; ring++) {
    const r = (R * ring) / 4;
    const pts = labels.map((_, i) => pt(i, r).map((v) => v.toFixed(1)).join(',')).join(' ');
    s += `<polygon points="${pts}" fill="none" stroke="#e2e8f0" stroke-width="1"/>`;
  }

  labels.forEach((lb, i) => {
    const [x, y] = pt(i, R);
    const [lx, ly] = pt(i, R + 22);
    s += `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="#e2e8f0"/>`;
    s += `<text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" font-size="11.5" fill="#46576b" text-anchor="middle" dominant-baseline="middle">${escapeHtml(lb)}</text>`;
  });

  for (const se of series) {
    const pts = se.values
      .map((v, i) => pt(i, Math.max(0.02, Math.min(1, Number(v) || 0)) * R).map((x) => x.toFixed(1)).join(','))
      .join(' ');
    s += `<polygon points="${pts}" fill="${se.fill}" fill-opacity="${se.opacity ?? 0.25}" stroke="${se.fill}" stroke-width="${se.strokeWidth ?? 2}"/>`;
    se.values.forEach((v, i) => {
      const [x, y] = pt(i, Math.max(0.02, Math.min(1, Number(v) || 0)) * R);
      s += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3" fill="${se.fill}"/>`;
    });
  }

  return s + '</svg>';
}
