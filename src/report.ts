
import { renderChart, fmtNum } from './chart';
import { LEGAL } from './config';
import { loadChampions } from './ddragon';

import type { Game } from './game';

const pct = (x: number) => `${Math.round(x * 100)} %`;

export async function buildMessage(
  game: Game,
  label: string,
  fallbackDurationSec?: number,
) {
  const champs = await loadChampions();

  const me =
    game.players.find((p) => p.isMe) ?? game.players[0];

  const seconds =
    game.durationSec ?? fallbackDurationSec ?? 0;

  const mins = Math.max(1, Math.round(seconds / 60));

  const subtitle =
    `${label} · ${mins} min · ` +
    new Date().toLocaleString('fr-FR', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });

  // --------------------------------------------------
  // 1. Préparation des joueurs
  // --------------------------------------------------

  const rows = game.players.map((p) => {
    const c = champs.get(p.championId);

    const champion =
      c?.id ??
      p.championName?.replace(/[^A-Za-z]/g, '') ??
      'Unknown';

    const base = {
      name: p.name,
      champion,
      label:
        c?.name ??
        p.championName ??
        `#${p.championId}`,
      teamId: p.teamId,
      isFriend: p.isMe,
    };

    return {
      ...base,

      // Dégâts infligés
      damage: {
        ...base,
        values: [
          p.physical,
          p.magic,
          p.trueDmg,
        ],
      },

      // Dégâts subis
      damageTaken: {
        ...base,
        values: [
          p.physicalDamageTaken ?? 0,
          p.magicDamageTaken ?? 0,
          p.trueDamageTaken ?? 0,
        ],
        extra: [
          {
            label: 'Self mitigated',
            value: p.damageSelfMitigated ?? 0,
          },
        ],
      },

      // Soins et boucliers
      healing: {
        ...base,
        values: [
          p.totalHeal ?? 0,
          p.totalDamageShieldedOnTeammates ?? 0,
        ],
        extra: [
          {
            label: 'Soins aux alliés',
            value: p.totalHealsOnTeammates ?? 0,
          },
        ],
      },
    };
  });

  // --------------------------------------------------
  // 2. Graphique des dégâts infligés
  // --------------------------------------------------

  const damagePng = await renderChart({
    title: 'Dégâts infligés aux champions',
    subtitle,

    segments: [
      {
        label: 'Physiques',
        color: '#e8743b',
      },
      {
        label: 'Magiques',
        color: '#a569e8',
      },
      {
        label: 'Bruts',
        color: '#e8e8e8',
      },
    ],

    rows: rows.map((r) => r.damage),
  });

  // --------------------------------------------------
  // 3. Graphique des dégâts subis
  // --------------------------------------------------

  const damageTakenPng = await renderChart({
    title: 'Dégâts subis',
    subtitle,

    segments: [
      {
        label: 'Physiques',
        color: '#e8743b',
      },
      {
        label: 'Magiques',
        color: '#a569e8',
      },
      {
        label: 'Bruts',
        color: '#e8e8e8',
      },
    ],

    rows: rows.map((r) => r.damageTaken),
  });

  // --------------------------------------------------
  // 4. Graphique des soins et boucliers
  // --------------------------------------------------

  const healingPng = await renderChart({
    title: 'Soins et boucliers',
    subtitle,

    segments: [
      {
        label: 'Soins totaux',
        color: '#57b894',
      },
      {
        label: 'Boucliers aux alliés',
        color: '#a569e8',
      },
    ],

    rows: rows.map((r) => r.healing),
  });

  // --------------------------------------------------
  // 5. Statistiques du joueur principal
  // --------------------------------------------------

  const team = game.players.filter(
    (p) => p.teamId === me.teamId,
  );

  const teamDmg = team.reduce(
    (s, p) => s + p.total,
    0,
  );

  const rank = [...game.players]
    .sort((a, b) => b.total - a.total)
    .findIndex((p) => p === me) + 1;

  const kda =
    (me.kills + me.assists) /
    Math.max(1, me.deaths);

  const champName =
    champs.get(me.championId)?.name ??
    me.championName ??
    '';

  const win = me.win;

  // --------------------------------------------------
  // 6. Embed principal : dégâts infligés
  // --------------------------------------------------

  const description =
    `**${me.name}** · ${champName}\n` +
    `${me.kills}/${me.deaths}/${me.assists} ` +
    `(KDA ${kda.toFixed(1)}) · ` +
    `${fmtNum(me.total)} dégâts ` +
    `(${pct(teamDmg ? me.total / teamDmg : 0)} de l'équipe) · ` +
    `**n°${rank}/${game.players.length}** en dégâts · ` +
    `${fmtNum(me.gold)} or`;

  const embed = {
    title:
      `${win === undefined ? '🎮' : win ? '🏆 Victoire' : '💀 Défaite'} — ` +
      `${label} · ${mins} min`,

    description,

    color:
      win === undefined
        ? 0xc9a84c
        : win
          ? 0x3ba55d
          : 0xed4245,

    image: {
      url: 'attachment://degats.png',
    },

    footer: {
      text: LEGAL,
    },

    timestamp: new Date().toISOString(),
  };

  // --------------------------------------------------
  // 7. Embed dégâts subis
  // --------------------------------------------------

  const damageTakenEmbed = {
    title: `🛡️ Dégâts subis — ${label}`,

    description:
      'Comparaison des dégâts physiques, magiques et bruts subis par les 10 joueurs.\n' +
      'Les dégâts atténués sont affichés sous chaque joueur.',

    color: 0x4a90e2,

    image: {
      url: 'attachment://degats-subis.png',
    },

    footer: {
      text: LEGAL,
    },

    timestamp: new Date().toISOString(),
  };

  // --------------------------------------------------
  // 8. Embed soins et boucliers
  // --------------------------------------------------

  const healingEmbed = {
    title: `💚 Soins et boucliers — ${label}`,

    description:
      'Comparaison des soins totaux et des boucliers apportés aux alliés.\n' +
      'Les soins aux alliés sont détaillés sous chaque joueur.',

    color: 0x57b894,

    image: {
      url: 'attachment://soins-boucliers.png',
    },

    footer: {
      text: LEGAL,
    },

    timestamp: new Date().toISOString(),
  };

  // --------------------------------------------------
  // 9. Retour
  // --------------------------------------------------

  return {
    png: damagePng,
    damageTakenPng,
    healingPng,

    embed,
    damageTakenEmbed,
    healingEmbed,

    // Pratique pour Discord.js
    files: [
      {
        attachment: damagePng,
        name: 'degats.png',
      },
      {
        attachment: damageTakenPng,
        name: 'degats-subis.png',
      },
      {
        attachment: healingPng,
        name: 'soins-boucliers.png',
      },
    ],

    embeds: [
      embed,
      damageTakenEmbed,
      healingEmbed,
    ],
  };
}
