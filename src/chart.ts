
import {
  createCanvas,
  loadImage,
  type Image,
  type SKRSContext2D,
} from '@napi-rs/canvas';

import { championIcon, latestVersion } from './ddragon';

export interface ChartRow {
  name: string;
  champion: string;
  teamId: number;
  isFriend: boolean;
  values: number[];
  label?: string;
  extra?: {
    label: string;
    value: number;
  }[];
}

export interface ChartSpec {
  title: string;
  subtitle: string;
  segments: {
    label: string;
    color: string;
  }[];
  rows: ChartRow[];
}

const FONT = (size: number, weight = '400') =>
  `${weight} ${size}px "DejaVu Sans", Arial, sans-serif`;

const sum = (a: number[]) =>
  a.reduce((x, y) => x + y, 0);

export const fmtNum = (n: number) =>
  String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

const iconCache = new Map<string, Image | null>();

async function icon(champion: string): Promise<Image | null> {
  if (iconCache.has(champion)) {
    return iconCache.get(champion) ?? null;
  }

  try {
    const res = await fetch(
      championIcon(await latestVersion(), champion),
    );

    if (!res.ok) throw new Error(String(res.status));

    const img = await loadImage(
      Buffer.from(await res.arrayBuffer()),
    );

    iconCache.set(champion, img);
    return img;
  } catch {
    iconCache.set(champion, null);
    return null;
  }
}

function fit(
  ctx: SKRSContext2D,
  text: string,
  maxW: number,
): string {
  if (ctx.measureText(text).width <= maxW) return text;

  let t = text;

  while (
    t.length > 1 &&
    ctx.measureText(t + '…').width > maxW
  ) {
    t = t.slice(0, -1);
  }

  return t + '…';
}

/**
 * Graphique horizontal à barres empilées.
 * - Une ligne par joueur.
 * - Tri décroissant.
 * - Les amis sont surlignés en doré.
 * - Les statistiques extra sont affichées sous la barre.
 */
export async function renderChart(
  spec: ChartSpec,
): Promise<Buffer> {
  const W = 1000;
  const ROW = 64;
  const TOP = 92;
  const BOTTOM = 52;
  const PAD = 24;

  const rows = [...spec.rows].sort(
    (a, b) => sum(b.values) - sum(a.values),
  );

  const H = TOP + rows.length * ROW + BOTTOM;

  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');

  // Background
  ctx.fillStyle = '#17140f';
  ctx.fillRect(0, 0, W, H);

  // Title
  ctx.fillStyle = '#c9a84c';
  ctx.font = FONT(22, '700');
  ctx.fillText(spec.title, PAD, 40);

  // Subtitle
  ctx.fillStyle = '#9d9283';
  ctx.font = FONT(14);
  ctx.fillText(spec.subtitle, PAD, 66);

  const max = Math.max(
    1,
    ...rows.map((r) => sum(r.values)),
  );

  const barX = 270;
  const barW = W - barX - 150 - PAD;

  const icons = await Promise.all(
    rows.map((r) => icon(r.champion)),
  );

  rows.forEach((r, i) => {
    const y = TOP + i * ROW;

    // Friend background
    if (r.isFriend) {
      ctx.fillStyle = 'rgba(201,168,76,0.12)';
      ctx.fillRect(
        PAD - 8,
        y,
        W - 2 * PAD + 16,
        ROW - 4,
      );
    }

    // Team indicator
    ctx.fillStyle =
      r.teamId === 100 ? '#4a90e2' : '#e5534b';

    ctx.fillRect(PAD, y + 4, 5, ROW - 12);

    // Champion icon
    const im = icons[i];

    if (im) {
      ctx.drawImage(im, PAD + 14, y + 3, 38, 38);
    } else {
      ctx.fillStyle = '#2a251d';
      ctx.fillRect(PAD + 14, y + 3, 38, 38);
    }

    // Player name
    ctx.fillStyle = r.isFriend ? '#e8d5a3' : '#f2e9d8';
    ctx.font = FONT(15, r.isFriend ? '700' : '400');

    ctx.fillText(
      fit(
        ctx,
        (r.isFriend ? '★ ' : '') + r.name,
        170,
      ),
      PAD + 64,
      y + 20,
    );

    // Champion name
    ctx.fillStyle = '#9d9283';
    ctx.font = FONT(12);

    ctx.fillText(
      r.label ?? r.champion,
      PAD + 64,
      y + 37,
    );

    // Stacked bar
    let x = barX;

    r.values.forEach((v, k) => {
      const w = (Math.max(0, v) / max) * barW;

      ctx.fillStyle = spec.segments[k].color;
      ctx.fillRect(x, y + 8, w, 24);

      x += w;
    });

    // Total
    ctx.fillStyle = '#f2e9d8';
    ctx.font = FONT(14, '600');

    ctx.fillText(
      fmtNum(sum(r.values)),
      x + 10,
      y + 26,
    );

    // Extra statistics
    if (r.extra?.length) {
      const extraText = r.extra
        .map((e) => `${e.label}: ${fmtNum(e.value)}`)
        .join('  ·  ');

      ctx.fillStyle = '#b7a995';
      ctx.font = FONT(11);

      ctx.fillText(
        fit(ctx, extraText, W - barX - PAD - 20),
        barX,
        y + 51,
      );
    }
  });

  // Legend
  let lx = PAD;
  const ly = H - 24;

  ctx.font = FONT(12);

  for (const s of spec.segments) {
    ctx.fillStyle = s.color;
    ctx.fillRect(lx, ly - 10, 12, 12);

    ctx.fillStyle = '#9d9283';
    ctx.fillText(s.label, lx + 18, ly);

    lx += 18 + ctx.measureText(s.label).width + 24;
  }

  // Team legend
  ctx.fillStyle = '#4a90e2';
  ctx.fillRect(W - 250, ly - 10, 5, 12);

  ctx.fillStyle = '#9d9283';
  ctx.fillText('Bleu', W - 240, ly);

  ctx.fillStyle = '#e5534b';
  ctx.fillRect(W - 190, ly - 10, 5, 12);

  ctx.fillStyle = '#9d9283';
  ctx.fillText('Rouge', W - 180, ly);

  return canvas.toBuffer('image/png');
}
