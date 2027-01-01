import { readFile, writeFile } from 'node:fs/promises';
const archive = new URL('../../api/database/imports/legacy-prompts.json', import.meta.url);

const destination = process.argv[2];
if (!destination) {
  console.error('Usage: node web/scripts/export-legacy-prompts.mjs <private-output.json>');
  process.exit(1);
}

await writeFile(destination, await readFile(archive), {
  flag: 'wx',
  mode: 0o600,
});