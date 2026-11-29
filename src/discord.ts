
import fs from 'node:fs';
import { config } from './config';

interface ChartFile {
  png: Buffer;
  name: string;
}

export async function deliver(
  files: ChartFile[],
  embeds: Record<string, unknown>[],
  id: string | number,
) {
  // Sauvegarde locale des graphiques
  if (config.savePng) {
    fs.mkdirSync('out', { recursive: true });

    for (const file of files) {
      fs.writeFileSync(
        `out/game-${id}-${file.name}`,
        file.png,
      );
    }
  }

  // Aucun webhook configuré
  if (!config.webhookUrl) {
    return 'saved';
  }

  const form = new FormData();

  // Les trois embeds
  form.append(
    'payload_json',
    JSON.stringify({
      username: 'LoL Agent',
      embeds,
    }),
  );

  // Les pièces jointes
  files.forEach((file, index) => {
    form.append(
      `files[${index}]`,
      new Blob(
        [new Uint8Array(file.png)],
        { type: 'image/png' },
      ),
      file.name,
    );
  });

  const res = await fetch(config.webhookUrl, {
    method: 'POST',
    body: form,
  });

  if (!res.ok) {
    throw new Error(
      `Webhook Discord : HTTP ${res.status} (URL révoquée ou salon supprimé ?)`,
    );
  }

  return 'posted';
}
