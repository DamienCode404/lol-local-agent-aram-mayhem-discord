import 'dotenv/config';

const opt = (k: string, d: string) => process.env[k]?.split('#')[0].trim() || d;

export const config = {
  webhookUrl: opt('DISCORD_WEBHOOK_URL', ''),
  gameLabel: opt('GAME_LABEL', ''),
  onlyQueueIds: opt('ONLY_QUEUE_IDS', '').split(',').map((s) => Number(s.trim())).filter((n) => n > 0),
  savePng: opt('SAVE_PNG', 'true') === 'true',
  debugDump: opt('DEBUG_DUMP', 'true') === 'true',
  pollSeconds: Math.max(1, Number(opt('POLL_SECONDS', '2'))),
  lockfilePath: opt('LOCKFILE_PATH', ''),
};

if (config.webhookUrl && !/^https:\/\/(?:(?:canary|ptb)\.)?discord(?:app)?\.com\/api\/webhooks\/\d+\/[\w-]+$/.test(config.webhookUrl)) {
  console.error("❌ DISCORD_WEBHOOK_URL n'a pas le bon format (https://discord.com/api/webhooks/<id>/<token>). Recopie l'URL du webhook en entier.");
  process.exit(1);
}

// Mention légale exigée par la Developer API Policy de Riot
export const LEGAL =
  "Ce projet n'est pas approuvé par Riot Games et ne reflète pas les vues ou opinions de Riot Games ni de toute personne impliquée dans la production ou la gestion des propriétés de Riot Games. Riot Games et toutes les propriétés associées sont des marques ou marques déposées de Riot Games, Inc.";
