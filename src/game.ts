// Modèle unique + lecture tolérante des deux formats du client :
//  - /lol-end-of-game/v1/eog-stats-block  (immédiat, clés EN_MAJUSCULES_SNAKE)
//  - /lol-match-history/v1/games/{id}     (peut arriver après quelques secondes/minutes, clés camelCase)
export interface Player {
  puuid?: string; name: string; championId: number; championName?: string; teamId: number; isMe: boolean;
  win?: boolean; kills: number; deaths: number; assists: number;
  physical: number; magic: number; trueDmg: number; total: number;
  taken: number; mitigated: number;                       // dégâts subis / dégâts réduits sur soi (armure, RM, boucliers perso)
  heal: number; healAllies: number; shieldAllies: number; // soins totaux / soins effectifs sur alliés / boucliers sur alliés
  gold: number; cs: number; vision: number;
  augments: number[];
  aliases: string[]; tag?: string;                        // variantes du pseudo (pour retrouver les potes du JSON)
}
export interface Game { gameId?: number; durationSec?: number; players: Player[] }
export interface Friend { gameName: string; tagLine?: string; nickname?: string; puuid?: string }
export interface Me { puuid?: string; names: string[] }

export const norm = (k: string) => k.toLowerCase().replace(/_/g, '');

/** Lecteur de stats insensible à la casse et au style : TOTAL_DAMAGE_TAKEN == totalDamageTaken. */
export function stats(raw: Record<string, any> | undefined) {
  const m = new Map(Object.entries(raw ?? {}).map(([k, v]) => [norm(k), v]));
  return (...keys: string[]): number => {
    for (const k of keys) {
      const v = m.get(norm(k));
      if (typeof v === 'number' && Number.isFinite(v)) return v;
    }
    return 0;
  };
}

/** Augments pris : clés playerAugment1..N (stats ou racine du joueur) ou tableau `augments`. */
export function augmentIds(...sources: any[]): number[] {
  const found: [number, number][] = [];
  for (const src of sources) {
    for (const [k, v] of Object.entries(src ?? {})) {
      const m = /^playeraugment(\d+)$/.exec(norm(k));
      if (m && typeof v === 'number' && v > 0) found.push([Number(m[1]), v]);
    }
    for (const key of ['augments', 'playerAugments']) {
      if (Array.isArray(src?.[key])) {
        src[key].forEach((v: any, i: number) => {
          const id = typeof v === 'number' ? v : v?.id;
          if (typeof id === 'number' && id > 0) found.push([100 + i, id]);
        });
      }
    }
  }
  const seen = new Set<number>();
  return found.sort((a, b) => a[0] - b[0]).map(([, id]) => id).filter((id) => !seen.has(id) && !!seen.add(id));
}

export function toMe(summoner: any): Me {
  const names = [summoner?.gameName, summoner?.displayName, summoner?.internalName, summoner?.summonerName]
    .filter(Boolean).map((s: string) => s.toLowerCase());
  return { puuid: summoner?.puuid, names };
}

export const isMe = (me: Me, puuid?: string, name?: string) =>
  (!!me.puuid && puuid === me.puuid) || (!!name && me.names.includes(name.toLowerCase()));

function finish(players: Player[], gameId?: number, durationSec?: number): Game | null {
  // Données jugées incomplètes tant qu'aucun dégât n'est renseigné (le client remplit parfois les stats avec retard)
  if (players.length < 2 || players.every((p) => p.total === 0)) return null;
  return { gameId, durationSec, players };
}

type Base = Pick<Player, 'puuid' | 'name' | 'championId' | 'championName' | 'teamId' | 'isMe' | 'win' | 'aliases' | 'tag'>;

function build(raw: any, base: Base): Player {
  const g = stats(raw.stats);
  const physical = g('physicalDamageDealtToChampions');
  const magic = g('magicDamageDealtToChampions');
  const trueDmg = g('trueDamageDealtToChampions');
  return {
    ...base,
    kills: g('championsKilled', 'kills'),
    deaths: g('numDeaths', 'deaths'),
    assists: g('assists'),
    physical, magic, trueDmg,
    total: g('totalDamageDealtToChampions') || physical + magic + trueDmg,
    taken: g('totalDamageTaken') || g('physicalDamageTaken') + g('magicDamageTaken', 'magicalDamageTaken') + g('trueDamageTaken'),
    mitigated: g('damageSelfMitigated', 'totalDamageSelfMitigated'),
    heal: g('totalHeal'),
    healAllies: g('totalHealsOnTeammates', 'totalHealOnTeammates'),
    shieldAllies: g('totalDamageShieldedOnTeammates'),
    gold: g('goldEarned'),
    cs: g('minionsKilled', 'totalMinionsKilled') + g('neutralMinionsKilled'),
    vision: g('visionScore'),
    augments: augmentIds(raw, raw.stats),
  };
}

export function fromEog(json: any, me: Me): Game | null {
  if (!Array.isArray(json?.teams)) return null;
  const players: Player[] = [];
  for (const t of json.teams) {
    for (const p of t.players ?? []) {
      const name = p.riotIdGameName ?? p.summonerName ?? p.gameName ?? '?';
      const aliases = [name, p.riotIdGameName, p.gameName, p.summonerName, p.displayName].filter(Boolean) as string[];
      players.push(build(p, {
        puuid: p.puuid, name, aliases, tag: p.riotIdTagLine ?? p.tagLine,
        championId: Number(p.championId ?? 0), championName: p.championName,
        teamId: Number(t.teamId ?? p.teamId ?? 0), win: typeof t.isWinningTeam === 'boolean' ? t.isWinningTeam : undefined,
        isMe: isMe(me, p.puuid, name) || aliases.some((a) => isMe(me, undefined, a)) || !!p.isLocalPlayer,
      }));
    }
  }
  return finish(players, json.gameId ? Number(json.gameId) : undefined, json.gameLength ? Number(json.gameLength) : undefined);
}

export function fromHistory(json: any, me: Me): Game | null {
  if (!Array.isArray(json?.participants)) return null;
  const idents = new Map<number, any>((json.participantIdentities ?? []).map((i: any) => [i.participantId, i.player]));
  const players = json.participants.map((p: any): Player => {
    const who = idents.get(p.participantId);
    const name = who?.gameName ?? who?.summonerName ?? '?';
    const aliases = [name, who?.gameName, who?.summonerName].filter(Boolean) as string[];
    const w = p.stats?.win;
    return build(p, {
      puuid: who?.puuid, name, aliases, tag: who?.tagLine, championId: Number(p.championId ?? 0), teamId: Number(p.teamId ?? 0),
      win: typeof w === 'boolean' ? w : undefined, isMe: isMe(me, who?.puuid, name),
    });
  });
  return finish(players, json.gameId ? Number(json.gameId) : undefined, json.gameDuration ? Number(json.gameDuration) : undefined);
}

const key = (s?: string) => (s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

/** Retrouve un pote de friends.json dans la partie : par puuid si fourni, sinon par pseudo (+ tag quand les deux sont connus). */
export function findFriend(friends: Friend[], p: Player): Friend | undefined {
  return friends.find(
    (f) =>
      (!!f.puuid && f.puuid === p.puuid) ||
      (p.aliases.some((a) => key(a) === key(f.gameName)) && (!f.tagLine || !p.tag || key(f.tagLine) === key(p.tag))),
  );
}
