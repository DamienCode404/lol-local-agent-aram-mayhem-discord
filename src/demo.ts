// Faux bilan (sans client League) : out/demo-classement.png, et Discord si le webhook est rempli.
import fs from 'node:fs';
import { config } from './config';
import { deliver } from './discord';
import type { Friend, Game, Player } from './game';
import { buildMessage } from './report';

const P = (name: string, championName: string, championId: number, teamId: number, phys: number, magic: number, tr: number,
  k: number, d: number, a: number, extra: Partial<Player> = {}): Player => ({
  name, championName, championId, teamId, isMe: false, win: teamId === 100, kills: k, deaths: d, assists: a,
  physical: phys, magic, trueDmg: tr, total: phys + magic + tr, taken: 15000 + d * 2500, mitigated: 8000 + d * 1500,
  heal: 2000 + a * 300, healAllies: a * 150, shieldAllies: 0, gold: 10000 + k * 450, cs: 120 + k * 4, vision: 10 + a,
  augments: [1, 2, 3, 4], aliases: [name], ...extra,
});

const game: Game = {
  gameId: 999999, durationSec: 1260,
  players: [
    P('Toi', 'Jinx', 222, 100, 31200, 2100, 900, 14, 6, 11, { isMe: true, healAllies: 400, mitigated: 9800 }),
    P('Pote2', 'Ahri', 103, 100, 1200, 25800, 700, 9, 5, 15, { augments: [1, 2, 3, 4, 5] }),
    P('Pote3', 'Malphite', 54, 100, 3100, 8900, 300, 5, 8, 18, { taken: 61000, mitigated: 52000 }),
    P('Pote4', 'LeeSin', 64, 100, 14200, 900, 600, 7, 9, 12, { healAllies: 0 }),
    P('Pote5', 'Lulu', 117, 100, 800, 6200, 100, 2, 14, 25, { healAllies: 7800, shieldAllies: 9400, heal: 11000 }),
    P('Ennemi1', 'Zed', 238, 200, 21800, 600, 1100, 11, 10, 6),
    P('Ennemi2', 'Lux', 99, 200, 700, 19200, 400, 8, 11, 12, { shieldAllies: 4200 }),
    P('Ennemi3', 'Darius', 122, 200, 16100, 0, 2100, 7, 12, 9, { taken: 48000, mitigated: 30000 }),
    P('Ennemi4', 'Ezreal', 81, 200, 11200, 7900, 0, 6, 9, 10),
    P('Ennemi5', 'Thresh', 412, 200, 2100, 2400, 200, 1, 11, 20, { healAllies: 1200, shieldAllies: 2600 }),
  ],
};
const demoFriends: Friend[] = config.friends.length ? config.friends : ['Pote2', 'Pote3', 'Pote4', 'Pote5'].map((gameName) => ({ gameName }));

(async () => {
  const { images, embeds } = await buildMessage(game, config.gameLabel || 'ARAM Mayhem (démo)', undefined, demoFriends);
  fs.mkdirSync('out', { recursive: true });
  fs.writeFileSync('out/demo-classement.png', images[0].png);
  console.log('✅ Graphique de démo : out/demo-classement.png');
  if (config.webhookUrl) { await deliver(images, embeds, 'demo'); console.log('✅ Message de démo envoyé sur Discord (1 message, 1 image)'); }
})();
