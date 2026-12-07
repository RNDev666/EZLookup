// Runs from the npm "version" hook: copies the new package.json version into both manifests,
// so `npm version patch` is the only step needed to bump a release.
import { readFile, writeFile } from 'node:fs/promises';

const { version } = JSON.parse(await readFile('package.json', 'utf8'));

for (const file of ['manifest.chrome.json', 'manifest.firefox.json']) {
  const text = await readFile(file, 'utf8');
  const updated = text.replace(/("version"\s*:\s*")[^"]*(")/, `$1${version}$2`);
  if (updated === text && !text.includes(`"version": "${version}"`)) {
    throw new Error(`Could not find a "version" field in ${file}`);
  }
  await writeFile(file, updated);
  console.log(`${file} -> ${version}`);
}
