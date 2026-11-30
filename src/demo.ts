
// Génère un faux bilan (sans client League) pour tester les 3 graphiques
// et le webhook Discord : npm run demo

import { config } from './config';
import { deliver } from './discord';
import type { Game, Player } from './game';
import { buildMessage } from './report';

const P = (
  name: string,
  championName: string,
  championId: number,
  teamId: number,
  phys: number,
  magic: number,
  tr: number,
  k: number,
  d: number,
  a: number,
  isMe = false,
  takenPhys = 0,
  takenMagic = 0,
  takenTrue = 0,
  mitigated = 0,
  heal = 0,
  healAllies = 0,
  shieldAllies = 0,
): Player => ({
  name,
  championName,
  championId,
  teamId,
  isMe,
  win: teamId === 100,
  kills: k,
  deaths: d,
  assists: a,

  // Dégâts infligés
  physical: phys,
  magic,
  trueDmg: tr,
  total: phys + magic + tr,

  // Dégâts subis
  physicalDamageTaken: takenPhys,
  magicDamageTaken: takenMagic,
  trueDamageTaken: takenTrue,
  taken: takenPhys + takenMagic + takenTrue,
  damageSelfMitigated: mitigated,

  // Soins et boucliers
  totalHeal: heal,
  totalHealsOnTeammates: healAllies,
  totalDamageShieldedOnTeammates: shieldAllies,

  gold: 11000 + k * 400,
});

const game: Game = {
  gameId: 999999,
  durationSec: 1260,

  players: [
    // Équipe bleue
    P('Toi', 'Jinx', 222, 100, 31200, 2100, 900, 14, 6, 11, true,
      14500, 8500, 1200, 18000, 250, 0, 0),

    P('Pote2', 'Ahri', 103, 100, 1200, 25800, 700, 9, 5, 15, false,
      9000, 12000, 800, 14000, 1200, 500, 300),

    P('Pote3', 'Malphite', 54, 100, 3100, 8900, 300, 5, 8, 18, false,
      18000, 11000, 1500, 42000, 400, 0, 0),

    P('Pote4', 'LeeSin', 64, 100, 14200, 900, 600, 7, 9, 12, false,
      16000, 7000, 1000, 22000, 1800, 600, 0),

    P('Pote5', 'Lulu', 117, 100, 800, 6200, 100, 2, 7, 25, false,
      7000, 9000, 500, 12000, 8500, 6200, 18500),

    // Équipe rouge
    P('Adversaire1', 'Zed', 238, 200, 21800, 600, 1100, 11, 10, 6, false,
      12000, 6000, 1500, 16000, 100, 0, 0),

    P('Adversaire2', 'Lux', 99, 200, 700, 19200, 400, 8, 11, 12, false,
      8500, 11000, 700, 13000, 900, 300, 1200),

    P('Adversaire3', 'Darius', 122, 200, 16100, 0, 2100, 7, 12, 9, false,
      21000, 9000, 1800, 38000, 300, 0, 0),

    P('Adversaire4', 'Ezreal', 81, 200, 11200, 7900, 0, 6, 9, 10, false,
      13000, 10000, 900, 19000, 500, 0, 0),

    P('Adversaire5', 'Thresh', 412, 200, 2100, 2400, 200, 1, 11, 20, false,
      19000, 12000, 2000, 35000, 4200, 1800, 9500),
  ],
};

(async () => {
  try {
    const report = await buildMessage(
      game,
      config.gameLabel || 'ARAM Mayhem (démo)',
    );

    const files = [
      { png: report.png, name: 'degats.png' },
      { png: report.damageTakenPng, name: 'degats-subis.png' },
      { png: report.healingPng, name: 'soins-boucliers.png' },
    ];

    const embeds = [
      report.embed,
      report.damageTakenEmbed,
      report.healingEmbed,
    ];

    const how = await deliver(files, embeds, 'demo');

    console.log(
      how === 'posted'
        ? '✅ Les 3 graphiques de démo ont été envoyés sur Discord'
        : '✅ Les 3 graphiques de démo ont été enregistrés dans out/',
    );
  } catch (error) {
    console.error('❌ Erreur pendant la génération de la démo :', error);
    process.exitCode = 1;
  }
})();
