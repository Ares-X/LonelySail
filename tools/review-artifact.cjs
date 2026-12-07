'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {renderBuild} = require('./build-game.cjs');
const {qaGamePath} = require('./qa-build.cjs');
const {probeMarker} = require('./qa-bundle.cjs');

// A release can be sampled only if its corresponding instrumented build is known.
function reviewArtifact(input) {
  const source = path.resolve(input || qaGamePath());
  const bytes = fs.readFileSync(source);
  if (bytes.includes(probeMarker)) return {source,sample:source};
  const release = Buffer.from(renderBuild(false).get('lonelysail.html'));
  if (bytes.equals(release)) return {source,sample:qaGamePath()};
  throw Error('The offline game does not match this checkout. Use the sampler from its own revision, ' +
    'or supply its diagnostic HTML in the current probe format. Input: '+source);
}

module.exports = {reviewArtifact};
