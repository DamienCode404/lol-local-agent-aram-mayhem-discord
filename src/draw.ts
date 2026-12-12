import { loadImage, type Image, type SKRSContext2D } from '@napi-rs/canvas';
import { championIcon, latestVersion } from './ddragon';

export const FONT = (size: number, weight = '400') => `${weight} ${size}px "DejaVu Sans", Arial, sans-serif`;
export const fmtNum = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

const imgCache = new Map<string, Image | null>();
async function img(url: string): Promise<Image | null> {
  if (imgCache.has(url)) return imgCache.get(url) ?? null;
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(String(res.status));
    const im = await loadImage(Buffer.from(await res.arrayBuffer()));
    imgCache.set(url, im);
    return im;
  } catch {
    imgCache.set(url, null);
    return null;
  }
}
export async function firstImg(urls: string[]) {
  for (const u of urls) { const im = await img(u); if (im) return im; }
  return null;
}
export async function championImg(id: string) {
  try { return await img(championIcon(await latestVersion(), id)); } catch { return null; }
}

export const rarityColor = (r?: string) => {
  const s = (r ?? '').toLowerCase();
  return s.includes('prismatic') ? '#d96ba0' : s.includes('gold') ? '#e8c14a' : s.includes('silver') ? '#b8c2cc' : '#6b6358';
};

export function fit(ctx: SKRSContext2D, text: string, maxW: number): string {
  if (ctx.measureText(text).width <= maxW) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(t + '…').width > maxW) t = t.slice(0, -1);
  return t + '…';
}
