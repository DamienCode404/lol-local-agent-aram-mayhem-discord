// Génère un faux bilan (sans client League) pour tester le rendu et le webhook Discord : npm run demo
import { config } from './config';
import { deliver } from './discord';
import type { Game, Player } from './game';
import { buildMessage } from './report';

const P = (name: string, championName: string, championId: number, teamId: number, phys: number, magic: number, tr: number, k: number, d: number, a: number, isMe = false): Player => ({
  name, championName, championId, teamId, isMe, win: teamId === 100, kills: k, deaths: d, assists: a,
  physical: phys, magic, trueDmg: tr, total: phys + magic + tr, taken: 20000, gold: 11000 + k * 400,
});

const game: Game = {
  gameId: 999999, durationSec: 1260,
  players: [
    P('Toi', 'Jinx', 222, 100, 31200, 2100, 900, 14, 6, 11, true), P('Pote2', 'Ahri', 103, 100, 1200, 25800, 700, 9, 5, 15),
    P('Pote3', 'Malphite', 54, 100, 3100, 8900, 300, 5, 8, 18), P('Pote4', 'LeeSin', 64, 100, 14200, 900, 600, 7, 9, 12),
    P('Pote5', 'Lulu', 117, 100, 800, 6200, 100, 2, 7, 25),
    P('Adversaire1', 'Zed', 238, 200, 21800, 600, 1100, 11, 10, 6), P('Adversaire2', 'Lux', 99, 200, 700, 19200, 400, 8, 11, 12),
    P('Adversaire3', 'Darius', 122, 200, 16100, 0, 2100, 7, 12, 9), P('Adversaire4', 'Ezreal', 81, 200, 11200, 7900, 0, 6, 9, 10),
    P('Adversaire5', 'Thresh', 412, 200, 2100, 2400, 200, 1, 11, 20),
  ],
};

(async () => {
  const { png, embed } = await buildMessage(game, config.gameLabel || 'ARAM Mayhem (démo)');
  const how = await deliver(png, embed, 'demo');
  console.log(how === 'posted' ? '✅ Message de démo envoyé sur Discord' : '✅ Graphique de démo enregistré : out/game-demo.png');
})();
