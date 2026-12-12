// Liste TOUT ce que ton client expose sur une partie : npm run explore                    (dernière partie de ton historique)
//                                                       npm run explore -- debug/eog-123.json   (un fichier déjà enregistré)
import fs from 'node:fs';
import { augmentIds, isMe, norm, toMe, type Me } from './game';
import { findCreds, lcuGet, type Creds } from './lcu';

const CATS: [string, RegExp][] = [
  ['Augments', /augment|cherry/],
  ['Soins & boucliers', /heal|shield/],
  ['Dégâts subis & mitigés', /taken|mitigat/],
  ['Dégâts infligés', /damage|dmg/],
  ['Or', /gold/],
  ['Vision', /vision|ward/],
  ['Contrôle (CC)', /timecc|totaltimecc|crowd/],
  ['Kills / morts / séries', /kill|death|assist|spree|multi|firstblood|streak/],
  ['Objectifs', /turret|inhib|dragon|baron|objective|nexus|herald|horde/],
  ['Farm', /minion|neutral|creep|jungle/],
  ['Objets & achats', /^item|consumable|purchased/],
  ['Temps', /time|duration|length|spent|living|dead/],
];
const USED = new Set(['championskilled', 'kills', 'numdeaths', 'deaths', 'assists', 'physicaldamagedealttochampions', 'magicdamagedealttochampions',
  'truedamagedealttochampions', 'totaldamagedealttochampions', 'totaldamagetaken', 'physicaldamagetaken', 'magicdamagetaken', 'magicaldamagetaken',
  'truedamagetaken', 'damageselfmitigated', 'totaldamageselfmitigated', 'totalheal', 'totalhealsonteammates', 'totalhealonteammates',
  'totaldamageshieldedonteammates', 'goldearned', 'minionskilled', 'totalminionskilled', 'neutralminionskilled', 'visionscore']);

interface P { name: string; puuid?: string; raw: any; stats: Record<string, any> }

function participantsOf(json: any): P[] {
  const out: P[] = [];
  for (const t of json?.teams ?? []) for (const p of t.players ?? []) out.push({ name: p.riotIdGameName ?? p.summonerName ?? '?', puuid: p.puuid, raw: p, stats: p.stats ?? {} });
  const ids = new Map<number, any>((json?.participantIdentities ?? []).map((i: any) => [i.participantId, i.player]));
  for (const p of json?.participants ?? []) {
    const who = ids.get(p.participantId);
    out.push({ name: who?.gameName ?? who?.summonerName ?? '?', puuid: who?.puuid, raw: p, stats: p.stats ?? {} });
  }
  return out;
}

function analyze(json: any, me: Me | null, source: string) {
  const ps = participantsOf(json);
  if (!ps.length) { console.log(`\n⚠️  ${source} : aucun joueur trouvé (clés racine : ${Object.keys(json ?? {}).join(', ')})`); return; }
  const mine = (me && ps.find((p) => isMe(me, p.puuid, p.name))) || ps.find((p) => p.raw.isLocalPlayer) || ps[0];
  console.log(`\n════ ${source} — joueur analysé : ${mine.name} ════`);
  console.log(`Clés racine de la partie : ${Object.keys(json).join(', ')}`);
  console.log(`Clés du joueur (hors stats) : ${Object.keys(mine.raw).filter((k) => k !== 'stats').join(', ')}`);

  const nums = Object.entries(mine.stats).filter(([, v]) => typeof v === 'number') as [string, number][];
  const other = Object.entries(mine.stats).filter(([, v]) => typeof v !== 'number');
  const buckets = new Map<string, [string, number][]>();
  for (const [k, v] of nums) {
    const cat = CATS.find(([, re]) => re.test(norm(k)))?.[0] ?? 'Autres';
    buckets.set(cat, [...(buckets.get(cat) ?? []), [k, v]]);
  }
  for (const [cat] of [...CATS, ['Autres', /./] as [string, RegExp]]) {
    const list = buckets.get(cat);
    if (!list) continue;
    console.log(`\n── ${cat} (${list.length})`);
    for (const [k, v] of list) console.log(`  ${USED.has(norm(k)) || /^playeraugment\d+$/.test(norm(k)) ? '✅' : '  '} ${k} = ${v}`);
  }
  if (other.length) console.log(`\n── Valeurs non numériques : ${other.map(([k]) => k).join(', ')}`);
  console.log(`\nAugments détectés (ids) : ${augmentIds(mine.raw, mine.stats).join(', ') || 'aucun'}`);
  console.log(`✅ = déjà utilisé par l'agent · ${nums.length} valeurs numériques au total`);

  fs.mkdirSync('explore', { recursive: true });
  const file = `explore/rapport-${source.replace(/\W+/g, '_')}-${Date.now()}.json`;
  fs.writeFileSync(file, JSON.stringify({ joueur: mine.name, stats: mine.stats, racineJoueur: Object.keys(mine.raw) }, null, 2));
  console.log(`💾 Détail complet : ${file}`);
}

async function live(creds: Creds) {
  const me = toMe(await lcuGet(creds, '/lol-summoner/v1/current-summoner'));
  console.log(`Compte : ${me.names[0] ?? '?'}`);
  let gameId: number | undefined;
  try {
    const list = await lcuGet(creds, '/lol-match-history/v1/products/lol/current-summoner/matches?begIndex=0&endIndex=1');
    gameId = list?.games?.games?.[0]?.gameId;
  } catch (e) { console.log('⚠️  Historique du client indisponible :', e instanceof Error ? e.message : e); }
  console.log(`Dernière partie de l'historique : ${gameId ?? 'introuvable'}`);

  const tries: [string, string][] = [['historique', gameId ? `/lol-match-history/v1/games/${gameId}` : ''], ['écran de fin', '/lol-end-of-game/v1/eog-stats-block']];
  for (const [label, path] of tries) {
    if (!path) continue;
    try { analyze(await lcuGet(creds, path), me, label); } catch { console.log(`\nℹ️  ${label} : non disponible pour l'instant (normal pour l'écran de fin hors fin de partie)`); }
  }
  if (gameId) {
    try {
      const tl = await lcuGet(creds, `/lol-match-history/v1/game-timelines/${gameId}`);
      const frames = tl?.frames ?? tl?.info?.frames ?? [];
      console.log(`\n⏱️  Timeline : ${Array.isArray(frames) ? frames.length : 0} frames disponibles (or, XP, position, événements minute par minute).`);
    } catch { console.log('\n⏱️  Timeline : non disponible pour cette partie.'); }
  }
}

(async () => {
  const arg = process.argv[2];
  if (arg && fs.existsSync(arg)) { analyze(JSON.parse(fs.readFileSync(arg, 'utf8')), null, arg); return; }
  const creds = await findCreds();
  if (!creds) { console.log('❌ Client League introuvable : lance-le et connecte-toi, ou passe un fichier : npm run explore -- debug/eog-xxx.json'); return; }
  await live(creds);
})();
