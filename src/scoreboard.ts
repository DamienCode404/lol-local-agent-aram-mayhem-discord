import { createCanvas } from '@napi-rs/canvas';
import { FONT, championImg, firstImg, fit, fmtNum, rarityColor } from './draw';
import type { Player } from './game';

export interface Weights { damage: number; tank: number; support: number; kda: number }
export interface Augment { urls: string[]; rarity?: string }
export interface BoardRow {
  p: Player; displayName: string; champion: string; label: string;
  friend: boolean; highlight: boolean; augments: Augment[];
}
export interface Ranked extends BoardRow { score: number; rank: number }
export interface Footer { best: string; worst: string; bestLabel: string; worstLabel: string }

type Metric = keyof Weights;
const metric: Record<Metric, (p: Player) => number> = {
  damage: (p) => p.total,
  tank: (p) => p.taken + p.mitigated,
  support: (p) => p.healAllies + p.shieldAllies,
  kda: (p) => (p.kills + p.assists) / Math.max(1, p.deaths),
};

/** Score 0-100 : chaque stat est comparée au meilleur de la partie (1 = le meilleur), puis pondérée. */
export function rankRows(rows: BoardRow[], w: Weights): Ranked[] {
  const keys = Object.keys(metric) as Metric[];
  const max = Object.fromEntries(keys.map((k) => [k, Math.max(0, ...rows.map((r) => metric[k](r.p)))])) as Record<Metric, number>;
  const total = keys.reduce((s, k) => s + w[k], 0) || 1;
  return rows
    .map((r) => ({ ...r, score: (100 * keys.reduce((s, k) => s + w[k] * (max[k] > 0 ? metric[k](r.p) / max[k] : 0), 0)) / total, rank: 0 }))
    .sort((a, b) => b.score - a.score || b.p.total - a.p.total)
    .map((r, i) => ({ ...r, rank: i + 1 }));
}

const MEDAL = ['#e8c14a', '#c0c8d0', '#cd7f32'];
const DMG = [{ label: 'Physiques', color: '#e8743b' }, { label: 'Magiques', color: '#a569e8' }, { label: 'Bruts', color: '#e8e8e8' }];
const TANK = [{ label: 'Subis', color: '#e5534b' }, { label: 'Mitigés', color: '#8fa3b8' }];
const SUP = [{ label: 'Soins alliés', color: '#59d98e' }, { label: 'Boucliers alliés', color: '#d9e86b' }];
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);

export async function renderScoreboard(o: { title: string; subtitle: string; ranked: Ranked[]; weights: Weights; footer: Footer | null }): Promise<Buffer> {
  const W = 1440, PAD = 24, ROW = 58, AUG = 26, AGAP = 4, GAPC = 24;
  const rows = o.ranked;
  const maxAug = Math.max(0, ...rows.map((r) => r.augments.length));

  const stripeX = PAD + 48, iconX = stripeX + 12, augX = iconX + 44 + 10, augW = maxAug * (AUG + AGAP);
  const nameX = augX + augW + (maxAug ? 12 : 0), nameW = 160, kdaX = nameX + nameW + 12, kdaW = 96;
  const colsX = kdaX + kdaW + 16, scoreW = 130;
  const avail = W - colsX - PAD - scoreW - 3 * GAPC;
  const wDmg = Math.round(avail * 0.4), wTank = Math.round(avail * 0.32), wSup = avail - wDmg - wTank;
  const xDmg = colsX, xTank = xDmg + wDmg + GAPC, xSup = xTank + wTank + GAPC, xScore = xSup + wSup + GAPC;

  const rowsTop = 126, rowsEnd = rowsTop + rows.length * ROW;
  const legendY = rowsEnd + 28, noteY = legendY + 24, footTop = noteY + 20, FOOT = 58;
  const H = o.footer ? footTop + FOOT : noteY + 20;

  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#17140f'; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#c9a84c'; ctx.font = FONT(26, '700'); ctx.fillText(o.title, PAD, 42);
  ctx.fillStyle = '#9d9283'; ctx.font = FONT(15); ctx.fillText(o.subtitle, PAD, 68);

  ctx.fillStyle = '#c9a84c'; ctx.font = FONT(13, '700');
  const headY = rowsTop - 12;
  ctx.fillText('#', PAD + 10, headY); ctx.fillText('JOUEUR', iconX, headY); ctx.fillText('K / D / A', kdaX, headY);
  ctx.fillText('DÉGÂTS INFLIGÉS', xDmg, headY); ctx.fillText('SUBIS + MITIGÉS', xTank, headY);
  ctx.fillText('SOINS + BOUCLIERS', xSup, headY); ctx.fillText('SCORE', xScore, headY);
  ctx.fillStyle = '#3a3226'; ctx.fillRect(PAD, rowsTop - 6, W - 2 * PAD, 1);

  const cols = [
    { x: xDmg, w: wDmg, segs: DMG, vals: (p: Player) => [p.physical, p.magic, p.trueDmg] },
    { x: xTank, w: wTank, segs: TANK, vals: (p: Player) => [p.taken, p.mitigated] },
    { x: xSup, w: wSup, segs: SUP, vals: (p: Player) => [p.healAllies, p.shieldAllies] },
  ].map((c) => ({ ...c, max: Math.max(1, ...rows.map((r) => sum(c.vals(r.p)))) }));

  const [champImgs, augImgs] = await Promise.all([
    Promise.all(rows.map((r) => championImg(r.champion))),
    Promise.all(rows.map((r) => Promise.all(r.augments.map((a) => firstImg(a.urls))))),
  ]);

  rows.forEach((r, i) => {
    const y = rowsTop + i * ROW, mid = y + ROW / 2 - 2;
    if (r.highlight) { ctx.fillStyle = 'rgba(201,168,76,0.14)'; ctx.fillRect(PAD - 8, y, W - 2 * PAD + 16, ROW - 4); }

    ctx.fillStyle = MEDAL[i] ?? '#9d9283'; ctx.font = FONT(i < 3 ? 20 : 16, '700');
    ctx.fillText(`${r.rank}`, PAD + 10, mid + 7);

    ctx.fillStyle = r.p.teamId === 100 ? '#4a90e2' : '#e5534b'; ctx.fillRect(stripeX, y + 4, 5, ROW - 12);
    const im = champImgs[i];
    if (im) ctx.drawImage(im, iconX, y + 2, 44, 44); else { ctx.fillStyle = '#2a251d'; ctx.fillRect(iconX, y + 2, 44, 44); }

    r.augments.forEach((a, k) => {
      const cx = augX + k * (AUG + AGAP) + AUG / 2, cy = y + 24, rad = AUG / 2;
      ctx.beginPath(); ctx.arc(cx, cy, rad, 0, Math.PI * 2); ctx.fillStyle = '#2a251d'; ctx.fill();
      const ai = augImgs[i][k];
      if (ai) { ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, rad - 1, 0, Math.PI * 2); ctx.clip(); ctx.drawImage(ai, cx - rad, cy - rad, AUG, AUG); ctx.restore(); }
      ctx.beginPath(); ctx.arc(cx, cy, rad - 1, 0, Math.PI * 2); ctx.lineWidth = 2; ctx.strokeStyle = rarityColor(a.rarity); ctx.stroke();
    });

    ctx.fillStyle = r.highlight ? '#e8d5a3' : '#f2e9d8'; ctx.font = FONT(16, r.highlight ? '700' : '400');
    ctx.fillText(fit(ctx, (r.highlight ? '★ ' : '') + r.displayName, nameW), nameX, y + 22);
    ctx.fillStyle = '#9d9283'; ctx.font = FONT(12); ctx.fillText(fit(ctx, r.label, nameW), nameX, y + 40);

    const p = r.p, kda = (p.kills + p.assists) / Math.max(1, p.deaths);
    ctx.fillStyle = '#f2e9d8'; ctx.font = FONT(15, '600'); ctx.fillText(`${p.kills}/${p.deaths}/${p.assists}`, kdaX, y + 22);
    ctx.fillStyle = '#9d9283'; ctx.font = FONT(12); ctx.fillText(`KDA ${kda.toFixed(1)}`, kdaX, y + 40);

    for (const c of cols) {
      const vals = c.vals(p), barW = c.w - 78;
      let x = c.x;
      vals.forEach((v, k) => { const w = (v / c.max) * barW; ctx.fillStyle = c.segs[k].color; ctx.fillRect(x, y + 10, w, 26); x += w; });
      ctx.fillStyle = '#f2e9d8'; ctx.font = FONT(14, '600'); ctx.fillText(fmtNum(sum(vals)), x + 8, y + 29);
    }

    ctx.fillStyle = MEDAL[i] ?? '#f2e9d8'; ctx.font = FONT(22, '700'); ctx.fillText(r.score.toFixed(0), xScore, y + 26);
    ctx.fillStyle = '#2a251d'; ctx.fillRect(xScore, y + 34, scoreW - 24, 6);
    ctx.fillStyle = MEDAL[i] ?? '#8fa3b8'; ctx.fillRect(xScore, y + 34, ((scoreW - 24) * r.score) / 100, 6);
  });

  let lx = PAD; ctx.font = FONT(12);
  for (const s of [...DMG, ...TANK, ...SUP]) {
    ctx.fillStyle = s.color; ctx.fillRect(lx, legendY - 10, 12, 12);
    ctx.fillStyle = '#9d9283'; ctx.fillText(s.label, lx + 18, legendY);
    lx += 18 + ctx.measureText(s.label).width + 22;
  }
  ctx.fillStyle = '#4a90e2'; ctx.fillRect(W - 200, legendY - 10, 5, 12); ctx.fillStyle = '#9d9283'; ctx.fillText('Équipe bleue', W - 190, legendY);
  ctx.fillStyle = '#e5534b'; ctx.fillRect(W - 100, legendY - 10, 5, 12); ctx.fillStyle = '#9d9283'; ctx.fillText('Rouge', W - 90, legendY);
  const w = o.weights, tot = w.damage + w.tank + w.support + w.kda || 1, pc = (v: number) => Math.round((100 * v) / tot);
  ctx.fillStyle = '#7d7466';
  ctx.fillText(`Score = ${pc(w.damage)} % dégâts · ${pc(w.tank)} % encaissé (subis + mitigés) · ${pc(w.support)} % soutien (soins + boucliers) · ${pc(w.kda)} % KDA — chaque stat comparée au meilleur de la partie`, PAD, noteY);

  if (o.footer) {
    ctx.fillStyle = '#1f1a13'; ctx.fillRect(0, footTop, W, FOOT);
    ctx.fillStyle = '#c9a84c'; ctx.fillRect(0, footTop, W, 2);
    ctx.font = FONT(22, '700');
    ctx.fillStyle = '#59d98e'; ctx.fillText(`${o.footer.bestLabel} @${o.footer.best}`, PAD, footTop + 38);
    const worst = `${o.footer.worstLabel} @${o.footer.worst}`;
    ctx.fillStyle = '#e5534b'; ctx.fillText(worst, W - PAD - ctx.measureText(worst).width, footTop + 38);
  }
  return canvas.toBuffer('image/png');
}
