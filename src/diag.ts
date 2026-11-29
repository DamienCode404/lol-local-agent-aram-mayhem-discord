// Vérifie la connexion au client League sans rien poster. Lance-le avec le client ouvert : npm run diag
import { findCreds, lcuGet } from './lcu';

(async () => {
  const creds = await findCreds();
  if (!creds) { console.log("❌ Client League introuvable. Lance-le et connecte-toi (ou renseigne LOCKFILE_PATH dans .env)."); return; }
  console.log(`✅ Client trouvé (port ${creds.port})`);
  try {
    const me = await lcuGet(creds, '/lol-summoner/v1/current-summoner');
    console.log(`✅ Compte : ${me.gameName ?? me.displayName}#${me.tagLine ?? ''}`);
    console.log(`✅ Phase actuelle : ${await lcuGet(creds, '/lol-gameflow/v1/gameflow-phase')}`);
  } catch (e) {
    console.log('❌ Le client répond mal :', e instanceof Error ? e.message : e);
  }
})();
