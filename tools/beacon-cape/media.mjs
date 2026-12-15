import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import sources from './media-sources.json' with { type: 'json' };

export const output = new URL('../../output/beacon-cape/', import.meta.url);
export const files = Object.keys(sources);

function verify(name, bytes) {
  if (createHash('sha256').update(bytes).digest('hex') !== sources[name].sha256)
    throw Error('SHA-256 mismatch: ' + name);
  return bytes;
}

export function readMedia(name) {
  const path = sources[name].path;
  const url = path ? new URL('../../' + path, import.meta.url) : new URL(name, output);
  return verify(name, fs.readFileSync(url));
}

// Fetch only on explicit request. The game build and CPU tests stay offline.
if (import.meta.main) {
  fs.mkdirSync(output, { recursive: true });
  for (const name of files) {
    const { origin } = sources[name];
    const dest = new URL(name, output);
    if (origin && !fs.existsSync(dest)) {
      const bytes = execFileSync('curl', ['-fsSL', '--proto', '=https', '--max-time', '60', origin]);
      fs.writeFileSync(dest, verify(name, bytes));
    } else readMedia(name);
    console.log('Verified', name);
  }
}
