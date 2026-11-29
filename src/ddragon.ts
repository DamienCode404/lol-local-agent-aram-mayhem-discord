// Data Dragon : id numérique -> nom/identifiant du champion (pour les noms et les icônes)
const BASE = 'https://ddragon.leagueoflegends.com';
let ver: { exp: number; version: string } | null = null;
let champs: { exp: number; byKey: Map<number, { id: string; name: string }> } | null = null;

export async function latestVersion(): Promise<string> {
  if (ver && ver.exp > Date.now()) return ver.version;
  const versions = (await (await fetch(`${BASE}/api/versions.json`)).json()) as string[];
  ver = { exp: Date.now() + 3_600_000, version: versions[0] };
  return ver.version;
}
export const championIcon = (version: string, id: string) => `${BASE}/cdn/${version}/img/champion/${id}.png`;

export async function loadChampions() {
  if (champs && champs.exp > Date.now()) return champs.byKey;
  const byKey = new Map<number, { id: string; name: string }>();
  try {
    const v = await latestVersion();
    const data = (await (await fetch(`${BASE}/cdn/${v}/data/fr_FR/champion.json`)).json()) as { data: Record<string, any> };
    for (const c of Object.values(data.data)) byKey.set(Number(c.key), { id: c.id, name: c.name });
    champs = { exp: Date.now() + 3_600_000, byKey };
  } catch {
    champs = { exp: Date.now() + 60_000, byKey }; // hors-ligne : on réessaie dans 1 min
  }
  return byKey;
}
