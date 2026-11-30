# 🎮 LoL Local Agent — graphique de dégâts en fin de partie

Petit agent Windows qui tourne **sur ton PC** pendant que tu joues. Quand TA partie se termine, il lit l'écran de fin
du client League, génère un graphique des dégâts des 10 joueurs et le poste dans ton salon Discord.

- Uniquement **tes** parties, uniquement celles lancées **pendant que l'agent tourne** (aucun historique lu).
- Aucune clé Riot nécessaire : il parle au client League local (API LCU).
- Envoi Discord par **webhook** : pas besoin de bot ni de token.

## Installation (Windows)
1. Node.js 20+ (testé avec 24) : https://nodejs.org
2. Dans le dossier du projet :
   ```
   copy .env.example .env
   npm install
   ```
3. Webhook Discord : clic droit sur ton salon > *Modifier le salon* > *Intégrations* > *Webhooks* > *Nouveau webhook* > *Copier l'URL*,
   puis colle-la dans `.env` (`DISCORD_WEBHOOK_URL=`). Traite cette URL comme un mot de passe.

## Tester par étapes
```
npm run demo     # fausse partie -> out/game-demo.png (et Discord si le webhook est rempli)
npm run diag     # avec le client League ouvert : vérifie la connexion, affiche ton compte et la phase
npm start        # lance l'agent, puis joue une partie
```
Dans le terminal tu verras : `🎮 Partie en cours — file XXXX`, puis `🏁 Partie terminée`, puis `📨 Graphique envoyé`.
Le numéro de file affiché est celui de ARAM Mayhem : mets-le dans `ONLY_QUEUE_IDS=` pour ignorer toutes les autres files.

## Création des graphiques PNG (en cours d'amélioration)

<img width="1000" height="784" alt="image" src="https://github.com/user-attachments/assets/44a7bdb7-3bd9-4fd4-9990-31c98b46e39a" />
<img width="1000" height="784" alt="image" src="https://github.com/user-attachments/assets/867b86c1-f0d1-4cda-bc7e-1bc942a91d1d" />
<img width="1000" height="784" alt="image" src="https://github.com/user-attachments/assets/29a5181d-331a-444c-98ee-16c2578475f3" />

## Si le graphique ne sort pas
`DEBUG_DUMP=true` enregistre les réponses brutes du client dans `debug/`. Ces fichiers contiennent les pseudos des 10 joueurs :
vérifie-les avant de les partager.

## Notes
- L'API LCU n'est pas un service officiellement supporté par Riot : Riot demande qu'on lui déclare l'usage sur le Developer Portal.
- Le certificat du client est auto-signé : la vérification TLS n'est désactivée que pour les appels vers 127.0.0.1 (jamais globalement).
- La mention légale Riot est incluse dans chaque message.
