import fs from 'node:fs';
import { config } from './config';
import type { RenderedImage } from './report';

export async function deliver(images: RenderedImage[], embeds: Record<string, unknown>[], id: string | number) {
  if (config.savePng) {
    fs.mkdirSync('out', { recursive: true });
    for (const im of images) fs.writeFileSync(`out/game-${id}-${im.id}.png`, im.png);
  }
  if (!config.webhookUrl) return 'saved';

  // Un seul appel webhook = un seul message Discord (1 embed, 1 image)
  const form = new FormData();
  form.append('payload_json', JSON.stringify({ username: 'LoL Agent', embeds }));
  images.forEach((im, i) => form.append(`files[${i}]`, new Blob([new Uint8Array(im.png)], { type: 'image/png' }), im.name));
  const res = await fetch(config.webhookUrl, { method: 'POST', body: form });
  if (!res.ok) throw new Error(`Webhook Discord : HTTP ${res.status} (URL révoquée ou salon supprimé ?)`);
  return 'posted';
}
