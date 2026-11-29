// Agent local : surveille TES parties en direct et poste le graphique de dégâts à la fin de chacune.
// Aucun historique n'est lu : seules comptent les parties vues « en cours » pendant que l'agent tourne.
import { config } from './config';
import { deliver } from './discord';
import { fromEog, fromHistory, toMe, type Game, type Me } from './game';
import { findCreds, lcuGet, type Creds } from './lcu';
import { buildMessage } from './report';
import { dump, log, sleep } from './util';

interface Current { gameId?: number; queueId?: number; label: string; startedAt: number }

let creds: Creds | null = null;
let me: Me | null = null;
let phase = 'None';
let current: Current | null = null; // non-null = une partie est en cours
let waitingLogged = false;
const done = new Set<number>();

async function captureSession() {
  if (!creds || !current) return;
  try {
    const s = await lcuGet(creds, '/lol-gameflow/v1/session');
    const gd = s?.gameData;
    if (gd?.gameId) current.gameId = Number(gd.gameId);
    const q = gd?.queue;
    if (q) {
      current.queueId = Number(q.id);
      current.label = config.gameLabel || q.description || q.name || q.gameMode || 'Partie';
      log(`🎮 Partie en cours — file ${q.id} (${q.gameMode ?? '?'}) ${current.gameId ? `· id ${current.gameId}` : ''}`);
    }
  } catch { /* on réessaiera au prochain tick */ }
}

async function waitForStats(g: Current): Promise<Game | null> {
  if (!creds || !me) return null;
  let lastEog: unknown, lastHist: unknown;

  // 1) Écran de fin de partie : données immédiates (jusqu'à ~45 s)
  for (let i = 0; i < 22; i++) {
    try {
      const j = await lcuGet(creds, '/lol-end-of-game/v1/eog-stats-block');
      lastEog = j;
      const sameGame = !g.gameId || !j?.gameId || Number(j.gameId) === g.gameId; // évite de relire la partie précédente
      const game = sameGame ? fromEog(j, me) : null;
      if (game) { if (config.debugDump) dump('debug', 'eog', j); return game; }
    } catch { /* pas encore dispo */ }
    await sleep(2000);
  }

  // 2) Repli : historique du client (peut apparaître avec du retard)
  if (g.gameId) {
    for (let i = 0; i < 40; i++) {
      try {
        const j = await lcuGet(creds, `/lol-match-history/v1/games/${g.gameId}`);
        lastHist = j;
        const game = fromHistory(j, me);
        if (game) { if (config.debugDump) dump('debug', 'history', j); return game; }
      } catch { /* pas encore dispo */ }
      await sleep(5000);
    }
  }
  if (config.debugDump) { dump('debug', 'echec-eog', lastEog ?? null); dump('debug', 'echec-history', lastHist ?? null); }
  return null;
}


async function finishGame(g: Current) {
  if (
    config.onlyQueueIds.length &&
    g.queueId &&
    !config.onlyQueueIds.includes(g.queueId)
  ) {
    log(`⏭️  File ${g.queueId} ignorée (ONLY_QUEUE_IDS)`);
    return;
  }

  log('🏁 Partie terminée, récupération des stats…');

  const game = await waitForStats(g);

  if (!game) {
    log('❌ Stats introuvables (partie annulée/remake ? voir le dossier debug/)');
    return;
  }

  const id = game.gameId ?? g.gameId ?? Date.now();

  if (done.has(Number(id))) {
    return;
  }

  done.add(Number(id));

  // Génération des trois graphiques et embeds
  const report = await buildMessage(
    game,
    g.label,
    (Date.now() - g.startedAt) / 1000,
  );

  // Préparation des trois pièces jointes
  const files = [
    {
      png: report.png,
      name: 'degats.png',
    },
    {
      png: report.damageTakenPng,
      name: 'degats-subis.png',
    },
    {
      png: report.healingPng,
      name: 'soins-boucliers.png',
    },
  ];

  // Préparation des trois embeds
  const embeds = [
    report.embed,
    report.damageTakenEmbed,
    report.healingEmbed,
  ];

  // Envoi Discord ou sauvegarde locale
  const how = await deliver(files, embeds, id);

  if (how === 'posted') {
    log('📨 Les 3 graphiques ont été envoyés sur Discord !');
  } else {
    log('💾 Les 3 graphiques ont été enregistrés dans out/ (pas de webhook configuré)');
  }
}


async function tick() {
  if (!creds) {
    creds = await findCreds();
    if (!creds) {
      if (!waitingLogged) { log('⏳ Client League introuvable : lance-le, l\'agent se connectera tout seul…'); waitingLogged = true; }
      return;
    }
    waitingLogged = false;
    try { me = toMe(await lcuGet(creds, '/lol-summoner/v1/current-summoner')); }
    catch { creds = null; return; }
    log('🔌 Connecté au client League');
  }

  let p: unknown;
  try { p = await lcuGet(creds, '/lol-gameflow/v1/gameflow-phase'); }
  catch { creds = null; me = null; phase = 'None'; log('🔌 Client League fermé, en attente…'); return; }
  if (typeof p !== 'string') return;

  if (p === phase) {
    if (current && !current.gameId) await captureSession(); // l'id peut arriver un peu après le début
    return;
  }
  log(`↪ phase : ${phase} → ${p}`);
  phase = p;

  if (p === 'InProgress' || p === 'Reconnect') {
    if (!current) { current = { label: config.gameLabel || 'Partie', startedAt: Date.now() }; await captureSession(); }
    return;
  }
  if (current) { // toute sortie de partie (fin normale, remake, crash du client…)
    const g = current;
    current = null;
    void finishGame(g).catch((e) => log('❌', e instanceof Error ? e.message : e));
  }
}

async function main() {
  log(`🤖 Agent démarré — ${config.webhookUrl ? 'envoi Discord activé' : 'sans webhook : graphiques enregistrés dans out/'}`);
  log('   Seules les parties lancées pendant que cet agent tourne seront traitées.');
  for (;;) {
    try { await tick(); } catch (e) { log('⚠️', e instanceof Error ? e.message : e); }
    await sleep(config.pollSeconds * 1000);
  }
}
void main();
