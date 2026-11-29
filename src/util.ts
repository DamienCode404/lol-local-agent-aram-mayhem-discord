import fs from 'node:fs';

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
export const log = (...a: unknown[]) => console.log(`[${new Date().toLocaleTimeString('fr-FR')}]`, ...a);

export function dump(dir: string, name: string, data: unknown) {
  try {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(`${dir}/${name}-${Date.now()}.json`, JSON.stringify(data, null, 2));
  } catch { /* sans importance */ }
}
