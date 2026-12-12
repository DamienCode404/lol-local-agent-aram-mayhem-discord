import { loadAugments } from './augments';
import { config } from './config';
import { loadChampions } from './ddragon';
import { fmtNum } from './draw';
import { findFriend, type Friend, type Game } from './game';
import { rankRows, renderScoreboard, type BoardRow, type Footer } from './scoreboard';

const pct = (x: number) => `${Math.round(x * 100)} %`;
export interface RenderedImage { id: string; name: string; png: Buffer }

/** Un seul message Discord : 1 embed + 1 image (classement total de la partie). */
export async function buildMessage(game: Game, label: string, fallbackDurationSec?: number, friends: Friend[] = config.friends) {
  const [champs, augs] = await Promise.all([loadChampions(), config.showAugments ? loadAugments() : Promise.resolve(null)]);
  const me = game.players.find((p) => p.isMe) ?? game.players[0];
  const seconds = game.durationSec ?? fallbackDurationSec ?? 0;
  const mins = Math.max(1, Math.round(seconds / 60));
  const subtitle = `${label} · ${mins} min · ${new Date().toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })}`;

  const rows: BoardRow[] = game.players.map((p) => {
    const f = findFriend(friends, p);
    const c = champs.get(p.championId);
    return {
      p,
      displayName: f?.gameName ?? p.name,
      champion: c?.id ?? p.championName?.replace(/[^A-Za-z]/g, '') ?? 'Unknown',
      label: c?.name ?? p.championName ?? `#${p.championId}`,
      friend: !!f,
      highlight: !!f || (p.isMe && config.highlightMe), // potes du JSON + toi (désactivable : HIGHLIGHT_ME=false)
      augments: augs ? p.augments.map((id) => ({ urls: augs.get(id)?.urls ?? [], rarity: augs.get(id)?.rarity })) : [],
    };
  });
  const ranked = rankRows(rows, config.scoreWeights);

  // Footer : meilleur et dernier du classement, parmi toi + tes potes (ou les 10 joueurs si FOOTER_SCOPE=all / pas assez de potes)
  const group = ranked.filter((r) => r.p.isMe || r.friend);
  const pool = config.footerScope === 'all' || group.length < 2 ? ranked : group;
  const footer: Footer | null = pool.length >= 2
    ? { best: pool[0].displayName, worst: pool[pool.length - 1].displayName, bestLabel: config.footerBest, worstLabel: config.footerWorst }
    : null;

  const png = await renderScoreboard({ title: 'Classement de la partie', subtitle, ranked, weights: config.scoreWeights, footer });

  const meRow = ranked.find((r) => r.p === me)!;
  const teamDmg = game.players.filter((p) => p.teamId === me.teamId).reduce((s, p) => s + p.total, 0);
  const dmgRank = [...game.players].sort((a, b) => b.total - a.total).findIndex((p) => p === me) + 1;
  const kda = (me.kills + me.assists) / Math.max(1, me.deaths);
  const win = me.win;
  const medals = ['🥇', '🥈', '🥉'];

  const embed: Record<string, unknown> = {
    title: `${win === undefined ? '🎮' : win ? '🏆 Victoire' : '💀 Défaite'} — ${label} · ${mins} min`,
    color: win === undefined ? 0xc9a84c : win ? 0x3ba55d : 0xed4245,
    image: { url: 'attachment://classement.png' },
    timestamp: new Date().toISOString(),
  };

  const images: RenderedImage[] = [{ id: 'classement', name: 'classement.png', png }];
  return { images, embeds: [embed] };
}
