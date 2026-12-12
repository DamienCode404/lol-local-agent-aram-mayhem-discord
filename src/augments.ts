// Noms, raretés et icônes des augments (données du jeu publiées par CommunityDragon : cherry-augments.json)
const BASE = 'https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/';

export interface AugmentInfo { id: number; name: string; rarity: string; urls: string[] }
let cache: { exp: number; map: Map<number, AugmentInfo> } | null = null;

// "/lol-game-data/assets/ASSETS/UX/..." ou "assets/ux/..." -> URL publique (chemins en minuscules)
const toUrl = (p: string) => BASE + p.toLowerCase().replace(/^\/?lol-game-data\/assets\//, '').replace(/^\//, '');

export async function loadAugments(): Promise<Map<number, AugmentInfo>> {
  if (cache && cache.exp > Date.now()) return cache.map;
  const map = new Map<number, AugmentInfo>();
  try {
    const res = await fetch(`${BASE}v1/cherry-augments.json`);
    if (!res.ok) throw new Error(String(res.status));
    const data: any = await res.json();
    for (const a of (Array.isArray(data) ? data : Object.values(data ?? {})) as any[]) {
      const id = Number(a?.id);
      if (!Number.isFinite(id)) continue;
      const small: string = a.augmentSmallIconPath || a.iconSmall || '';
      const large: string = a.augmentLargeIconPath || a.iconLarge || (small ? small.replace(/small/i, 'large') : '');
      const urls = [...new Set([large, small].filter(Boolean).map(toUrl))];
      map.set(id, { id, name: a.name || a.nameTRA || `Augment ${id}`, rarity: a.rarity || '', urls });
    }
    cache = { exp: Date.now() + 3_600_000, map };
  } catch {
    cache = { exp: Date.now() + 60_000, map }; // hors-ligne : on réessaie dans 1 min, le graphique sort sans icônes d'augments
  }
  return map;
}
