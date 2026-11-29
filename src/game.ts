
// Modèle unique + lecture tolérante des deux formats du client :
//  - /lol-end-of-game/v1/eog-stats-block (EN_MAJUSCULES_SNAKE)
//  - /lol-match-history/v1/games/{id}   (camelCase)

export interface Player {
  puuid?: string;
  name: string;
  championId: number;
  championName?: string;
  teamId: number;
  isMe: boolean;

  win?: boolean;

  kills: number;
  deaths: number;
  assists: number;

  // Dégâts infligés aux champions
  physical: number;
  magic: number;
  trueDmg: number;
  total: number;

  // Dégâts subis
  taken: number;
  physicalDamageTaken: number;
  magicDamageTaken: number;
  trueDamageTaken: number;
  damageSelfMitigated: number;

  // Soins et boucliers
  totalHeal: number;
  totalHealsOnTeammates: number;
  totalDamageShieldedOnTeammates: number;

  gold: number;
}

export interface Game {
  gameId?: number;
  durationSec?: number;
  players: Player[];
}

export interface Me {
  puuid?: string;
  names: string[];
}

const norm = (k: string) =>
  k.toLowerCase().replace(/_/g, '');

/**
 * Lecteur de statistiques insensible à la casse
 * et au style :
 * TOTAL_DAMAGE_TAKEN == totalDamageTaken.
 */
function stats(raw: Record<string, any> | undefined) {
  const m = new Map(
    Object.entries(raw ?? {}).map(([k, v]) => [norm(k), v]),
  );

  return (...keys: string[]): number => {
    for (const k of keys) {
      const v = m.get(norm(k));

      if (typeof v === 'number' && Number.isFinite(v)) {
        return v;
      }
    }

    return 0;
  };
}

export function toMe(summoner: any): Me {
  const names = [
    summoner?.gameName,
    summoner?.displayName,
    summoner?.internalName,
    summoner?.summonerName,
  ]
    .filter(Boolean)
    .map((s: string) => s.toLowerCase());

  return {
    puuid: summoner?.puuid,
    names,
  };
}

const isMe = (
  me: Me,
  puuid?: string,
  name?: string,
) =>
  (!!me.puuid && puuid === me.puuid) ||
  (!!name && me.names.includes(name.toLowerCase()));

/**
 * Vérifie que les statistiques sont suffisamment renseignées.
 */
function finish(
  players: Player[],
  gameId?: number,
  durationSec?: number,
): Game | null {
  if (
    players.length < 2 ||
    players.every((p) => p.total === 0)
  ) {
    return null;
  }

  return {
    gameId,
    durationSec,
    players,
  };
}

/**
 * Construction commune des statistiques d'un joueur.
 */
function build(
  g: ReturnType<typeof stats>,
  base: Pick<
    Player,
    | 'puuid'
    | 'name'
    | 'championId'
    | 'championName'
    | 'teamId'
    | 'isMe'
    | 'win'
  >,
): Player {
  // ------------------------------------------
  // Dégâts infligés aux champions
  // ------------------------------------------

  const physical = g('physicalDamageDealtToChampions');
  const magic = g('magicDamageDealtToChampions');
  const trueDmg = g('trueDamageDealtToChampions');

  const total =
    g('totalDamageDealtToChampions') ||
    physical + magic + trueDmg;

  // ------------------------------------------
  // Dégâts subis
  // ------------------------------------------

  const physicalDamageTaken =
    g('physicalDamageTaken');

  const magicDamageTaken =
    g('magicDamageTaken');

  const trueDamageTaken =
    g('trueDamageTaken');

  const taken =
    g('totalDamageTaken') ||
    physicalDamageTaken +
      magicDamageTaken +
      trueDamageTaken;

  const damageSelfMitigated =
    g('damageSelfMitigated');

  // ------------------------------------------
  // Soins et boucliers
  // ------------------------------------------

  const totalHeal =
    g('totalHeal');

  const totalHealsOnTeammates =
    g('totalHealsOnTeammates');

  const totalDamageShieldedOnTeammates =
    g('totalDamageShieldedOnTeammates');

  // ------------------------------------------
  // Joueur final
  // ------------------------------------------

  return {
    ...base,

    kills: g('championsKilled', 'kills'),
    deaths: g('numDeaths', 'deaths'),
    assists: g('assists'),

    // Dégâts infligés
    physical,
    magic,
    trueDmg,
    total,

    // Dégâts subis
    taken,
    physicalDamageTaken,
    magicDamageTaken,
    trueDamageTaken,
    damageSelfMitigated,

    // Soins et boucliers
    totalHeal,
    totalHealsOnTeammates,
    totalDamageShieldedOnTeammates,

    // Économie
    gold: g('goldEarned'),
  };
}

/**
 * Lecture du format EOG :
 * /lol-end-of-game/v1/eog-stats-block
 */
export function fromEog(
  json: any,
  me: Me,
): Game | null {
  if (!Array.isArray(json?.teams)) {
    return null;
  }

  const players: Player[] = [];

  for (const t of json.teams) {
    for (const p of t.players ?? []) {
      const name =
        p.riotIdGameName ??
        p.summonerName ??
        p.gameName ??
        '?';

      players.push(
        build(stats(p.stats), {
          puuid: p.puuid,
          name,
          championId: Number(p.championId ?? 0),
          championName: p.championName,

          teamId: Number(
            t.teamId ?? p.teamId ?? 0,
          ),

          win:
            typeof t.isWinningTeam === 'boolean'
              ? t.isWinningTeam
              : undefined,

          isMe:
            isMe(me, p.puuid, name) ||
            !!p.isLocalPlayer,
        }),
      );
    }
  }

  return finish(
    players,
    json.gameId
      ? Number(json.gameId)
      : undefined,
    json.gameLength
      ? Number(json.gameLength)
      : undefined,
  );
}

/**
 * Lecture du format Match History :
 * /lol-match-history/v1/games/{id}
 */
export function fromHistory(
  json: any,
  me: Me,
): Game | null {
  if (!Array.isArray(json?.participants)) {
    return null;
  }

  const idents = new Map<number, any>(
    (json.participantIdentities ?? []).map(
      (i: any) => [i.participantId, i.player],
    ),
  );

  const players = json.participants.map(
    (p: any): Player => {
      const who = idents.get(p.participantId);

      const name =
        who?.gameName ??
        who?.summonerName ??
        '?';

      const w = p.stats?.win;

      return build(stats(p.stats), {
        puuid: who?.puuid,
        name,

        championId: Number(p.championId ?? 0),
        teamId: Number(p.teamId ?? 0),

        win:
          typeof w === 'boolean'
            ? w
            : undefined,

        isMe: isMe(me, who?.puuid, name),
      });
    },
  );

  return finish(
    players,
    json.gameId
      ? Number(json.gameId)
      : undefined,
    json.gameDuration
      ? Number(json.gameDuration)
      : undefined,
  );
}
