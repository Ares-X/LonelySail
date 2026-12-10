'use strict';
// Story content, read at build time from content/story/ and handed to the game as one
// constant (STORY_CONTENT). A diagnostic build adds the test content in content/story-test/,
// which exercises every event and command from the real entry points.
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const readJSON = file => JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));

module.exports = function storyContent({test = false} = {}) {
  const dirs = test ? ['content/story', 'content/story-test'] : ['content/story'];
  const worlds = dirs.map(dir => readJSON(dir + '/world.json'));
  return {places: worlds.flatMap(world => world.places)};
};
