// Assemble cf's Build Output from the existing esbuild toolchain.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { buildSync } = require('esbuild');

const targets = {
  staging: {
    worker: 'lonelysail-community-staging',
    domain: 'api-staging.lonelysail.app',
    origin: 'https://lonelysail-staging.pages.dev',
    database: '3e98bfad-610a-4e2f-a1e2-29ff81bceda6',
    limiter: '1001'
  },
  production: {
    worker: 'lonelysail-community-production',
    domain: 'api.lonelysail.app',
    origin: 'https://lonelysail.app',
    database: '8b1cb72a-568c-410e-bef4-404c2244eed0',
    limiter: '1002'
  }
};

function prepareCommunity(environment, destination) {
  const target = Object.hasOwn(targets, environment) ? targets[environment] : null;
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
  const databaseId = process.env.LONELYSAIL_BOTTLES_DATABASE_ID ?? target?.database;
  const enabled = process.env.LONELYSAIL_COMMUNITY_ENABLED ?? 'true';
  const encounters = process.env.LONELYSAIL_ENCOUNTERS_ENABLED ?? 'true';
  const relay = process.env.LONELYSAIL_ENCOUNTER_RELAY_ENABLED ?? 'false';
  if (!destination || !target || accountId !== '35552a95d8d360466b496cf1e038fd80' ||
      databaseId !== target.database || ![enabled, encounters, relay].every(flag => ['true', 'false'].includes(flag))) {
    throw Error('Supply staging or production, a build directory, the dedicated LonelySail account and the matching D1 database.');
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
    name: target.worker,
    compatibilityDate: '2026-11-24',
    domains: [target.domain],
    workersDev: false,
    previewUrls: false,
    env: {
      DB: { type: 'd1', id: databaseId },
      REQUEST_LIMITER: { type: 'rate-limit', namespace: target.limiter, simple: { limit: 60, period: 60 } },
      ALLOWED_ORIGIN: { type: 'text', value: target.origin },
      ONLINE_ENABLED: { type: 'text', value: enabled },
      ENCOUNTERS_ENABLED: { type: 'text', value: encounters },
      ENCOUNTER_RELAY_ENABLED: { type: 'text', value: relay },
      ...(relay === 'true' ? { ENCOUNTER_EXPRESSTURN: { type: 'secret' } } : {}),
      ENCOUNTERS: { type: 'durable-object', worker: target.worker, exportName: 'EncounterRendezvous' },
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
}

module.exports = { prepareCommunity };
if (require.main === module) prepareCommunity(process.argv[2], process.argv[3]);
