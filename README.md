# 🎮 LoL Local Agent — graphique de dégâts en fin de partie

Petit agent Windows qui tourne **sur ton PC** pendant que tu joues. Quand TA partie se termine, il lit l'écran de fin
du client League, génère un graphique des dégâts des 10 joueurs (toi et les joueurs dans le fichier friends.json surligné ★) et le poste dans ton salon Discord.

- Uniquement **tes** parties, uniquement celles lancées **pendant que l'agent tourne** (aucun historique lu).
- Aucune clé Riot nécessaire : il parle au client League local (API LCU).
- Envoi Discord par **webhook** : pas besoin de bot ni de token.

## Installation (Windows)
1. Node.js 20+ (testé avec 24) : https://nodejs.org
2. Dans le dossier du projet :
   ```
   copy .env.example .env
   copy friends.example.json friends.json
   npm install
   ```
3. Webhook Discord : clic droit sur ton salon > *Modifier le salon* > *Intégrations* > *Webhooks* > *Nouveau webhook* > *Copier l'URL*,
   puis colle-la dans `.env` (`DISCORD_WEBHOOK_URL=`). Traite cette URL comme un mot de passe.

## Tester par étapes
```
npm run demo     # fausse partie -> out/game-demo.png (et Discord si le webhook est rempli)
npm start        # lance l'agent, puis joue une partie
```
Dans le terminal tu verras : `🎮 Partie en cours — file XXXX`, puis `🏁 Partie terminée`, puis `📨 Graphique envoyé`.
Le numéro de file affiché est celui de ARAM Mayhem : mets-le dans `ONLY_QUEUE_IDS=` pour ignorer toutes les autres files.

## Graphique de demo

<img width="1440" height="836" alt="classement_lol_local_agent" src="https://github.com/user-attachments/assets/4ef53013-4fa7-4306-92af-168259f1495e" />

## Si le graphique ne sort pas
`DEBUG_DUMP=true` enregistre les réponses brutes du client dans `debug/`. Ces fichiers contiennent les pseudos des 10 joueurs :
vérifie-les avant de les partager.

## Notes
- L'API LCU n'est pas un service officiellement supporté par Riot : Riot demande qu'on lui déclare l'usage sur le Developer Portal.
- Le certificat du client est auto-signé : la vérification TLS n'est désactivée que pour les appels vers 127.0.0.1 (jamais globalement).
