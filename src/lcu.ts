// Accès à l'API locale du client League (LCU) : HTTPS sur 127.0.0.1, port et mot de passe changent à chaque lancement du client.
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import https from 'node:https';
import { config } from './config';

export interface Creds { port: number; password: string }

export class LcuError extends Error {
  constructor(public status: number, path: string) { super(`LCU ${status} sur ${path}`); }
}

const DEFAULT_LOCKFILES = [
  'C:\\Riot Games\\League of Legends\\lockfile',
  'D:\\Riot Games\\League of Legends\\lockfile',
  'E:\\Riot Games\\League of Legends\\lockfile',
];

// Format du lockfile : nom:pid:port:mot_de_passe:protocole
function fromLockfile(): Creds | null {
  for (const p of [config.lockfilePath, ...DEFAULT_LOCKFILES].filter(Boolean)) {
    try {
      const [, , port, password] = fs.readFileSync(p, 'utf8').trim().split(':');
      if (port && password) return { port: Number(port), password };
    } catch { /* absent : client fermé ou autre dossier */ }
  }
  return null;
}

// Repli si League n'est pas installé dans un dossier standard : lire les arguments du processus du client
function fromProcess(): Promise<Creds | null> {
  return new Promise((resolve) => {
    execFile(
      'powershell',
      ['-NoProfile', '-Command', `(Get-CimInstance Win32_Process -Filter "name='LeagueClientUx.exe'").CommandLine`],
      { timeout: 8000 },
      (err, stdout) => {
        if (err || !stdout) return resolve(null);
        const port = /--app-port=(\d+)/.exec(stdout)?.[1];
        const password = /--remoting-auth-token=([\w-]+)/.exec(stdout)?.[1];
        resolve(port && password ? { port: Number(port), password } : null);
      },
    );
  });
}

export async function findCreds(): Promise<Creds | null> {
  return fromLockfile() ?? (await fromProcess());
}

// Le client utilise un certificat auto-signé : on n'ignore la vérification QUE pour cet agent, pas globalement.
const agent = new https.Agent({ rejectUnauthorized: false });

export function lcuGet(creds: Creds, path: string): Promise<any> {
  return new Promise((resolve, reject) => {
    const req = https.request(
      {
        host: '127.0.0.1', port: creds.port, path, method: 'GET', agent,
        headers: { Authorization: 'Basic ' + Buffer.from(`riot:${creds.password}`).toString('base64'), Accept: 'application/json' },
      },
      (res) => {
        let body = '';
        res.on('data', (c) => (body += c));
        res.on('end', () => {
          if (res.statusCode !== 200) return reject(new LcuError(res.statusCode ?? 0, path));
          try { resolve(JSON.parse(body)); } catch { resolve(body); }
        });
      },
    );
    req.on('error', reject);
    req.setTimeout(5000, () => req.destroy(new Error('timeout')));
    req.end();
  });
}
