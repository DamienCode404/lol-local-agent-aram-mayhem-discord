import 'dotenv/config';
import fs from 'node:fs';
import type { Friend } from './game';

const opt = (k: string, d: string) => process.env[k]?.split('#')[0].trim() || d;
const fail = (msg: string): never => { console.error('❌ ' + msg); process.exit(1); };

/** friends.json : même format que players.json du bot de rapports ({gameName, tagLine, nickname}). "Pseudo#TAG" accepté dans gameName. */
function loadFriends(file: string): Friend[] {
  if (!fs.existsSync(file)) return [];
  try {
    const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!Array.isArray(raw)) throw new Error('le fichier doit contenir une liste [ {...}, {...} ]');
    return raw
      .map((f: any) => {
        let gameName = String(f.gameName ?? f.name ?? '').trim();
        let tagLine: string | undefined = f.tagLine ? String(f.tagLine).trim() : undefined;
        if (gameName.includes('#')) { const [g, t] = gameName.split('#'); gameName = g.trim(); tagLine = tagLine ?? t?.trim(); }
        return { gameName, tagLine, nickname: f.nickname ? String(f.nickname) : undefined, puuid: f.puuid ? String(f.puuid) : undefined };
      })
      .filter((f: Friend) => f.gameName);
  } catch (e) {
    return fail(`${file} illisible : ${e instanceof Error ? e.message : e}`);
  }
}

const weights = opt('SCORE_WEIGHTS', '35,25,15,25').split(',').map((x) => Number(x.trim()));
if (weights.length !== 4 || weights.some((w) => !Number.isFinite(w) || w < 0) || weights.every((w) => w === 0)) {
  fail('SCORE_WEIGHTS doit contenir 4 nombres positifs : dégâts,encaissé,soutien,kda (ex. 35,25,15,25)');
}
const scope = opt('FOOTER_SCOPE', 'friends');
if (scope !== 'friends' && scope !== 'all') fail('FOOTER_SCOPE doit valoir friends ou all');

export const config = {
  webhookUrl: opt('DISCORD_WEBHOOK_URL', ''),
  gameLabel: opt('GAME_LABEL', ''),
  onlyQueueIds: opt('ONLY_QUEUE_IDS', '').split(',').map((s) => Number(s.trim())).filter((n) => n > 0),
  friendsFile: opt('FRIENDS_FILE', './friends.json'),
  friends: loadFriends(opt('FRIENDS_FILE', './friends.json')),
  highlightMe: opt('HIGHLIGHT_ME', 'true') === 'true',
  scoreWeights: { damage: weights[0], tank: weights[1], support: weights[2], kda: weights[3] },
  footerBest: opt('FOOTER_BEST', 'Bien joué'),
  footerWorst: opt('FOOTER_WORST', 'Grosse merde'),
  footerScope: scope as 'friends' | 'all',
  showAugments: opt('SHOW_AUGMENTS', 'true') === 'true',
  savePng: opt('SAVE_PNG', 'true') === 'true',
  debugDump: opt('DEBUG_DUMP', 'true') === 'true',
  pollSeconds: Math.max(1, Number(opt('POLL_SECONDS', '2'))),
  lockfilePath: opt('LOCKFILE_PATH', ''),
};

if (config.webhookUrl && !/^https:\/\/(?:(?:canary|ptb)\.)?discord(?:app)?\.com\/api\/webhooks\/\d+\/[\w-]+$/.test(config.webhookUrl)) {
  fail("DISCORD_WEBHOOK_URL n'a pas le bon format (https://discord.com/api/webhooks/<id>/<token>). Recopie l'URL du webhook en entier.");
}
