// Assemble cf's Build Output from the existing esbuild toolchain.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { buildSync } = require('esbuild');

const destination = process.argv[2];
const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
const databaseId = process.env.LONELYSAIL_BOTTLES_DATABASE_ID;
const enabled = process.env.LONELYSAIL_COMMUNITY_ENABLED ?? 'true';
const encounters = process.env.LONELYSAIL_ENCOUNTERS_ENABLED ?? 'true';
const workerName = 'lonelysail-community-staging';
if (!destination || accountId !== '35552a95d8d360466b496cf1e038fd80' ||
    !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(databaseId ?? '') ||
    ![enabled, encounters].every(flag => ['true', 'false'].includes(flag))) {
  throw Error('Supply a build directory, the dedicated LonelySail account, a staging D1 UUID and optional true/false flags.');
}

const output = path.resolve(destination, '.cloudflare/output/v1');
const worker = path.join(output, 'workers/default');
fs.mkdirSync(worker, { recursive: true });
function writeConfig(file, data) {
  fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n');
}
writeConfig(path.join(output, 'config.json'), {
  settings: { accountId },
  buildContext: { isPreview: false }
});
writeConfig(path.join(worker, 'worker.config.json'), {
  name: workerName,
  compatibilityDate: '2026-11-24',
  domains: ['api-staging.lonelysail.app'],
  workersDev: false,
  previewUrls: false,
  env: {
    DB: { type: 'd1', id: databaseId },
    REQUEST_LIMITER: { type: 'rate-limit', namespace: '1001', simple: { limit: 60, period: 60 } },
    ALLOWED_ORIGIN: { type: 'text', value: 'https://lonelysail-staging.pages.dev' },
    ONLINE_ENABLED: { type: 'text', value: enabled },
    ENCOUNTERS_ENABLED: { type: 'text', value: encounters },
    ENCOUNTERS: { type: 'durable-object', worker: workerName, exportName: 'EncounterRendezvous' },
    CHALLENGE_SECRET: { type: 'secret' }
  },
  exports: { EncounterRendezvous: { type: 'durable-object', storage: 'sqlite' } },
  triggers: [{ type: 'scheduled', schedule: '*/30 * * * *' }],
  manifest: { type: 'complete', mainModule: 'worker.mjs', modules: { 'worker.mjs': { type: 'esm' } } }
});
buildSync({
  entryPoints: [path.join(__dirname, 'worker.mjs')],
  bundle: true,
  format: 'esm',
  platform: 'browser',
  external: ['cloudflare:workers'],
  outfile: path.join(worker, 'bundle/worker.mjs')
});
