// Input: NUL-separated paths changed by this PR's merge. Output: smoke test names.
'use strict';

const fs = require('node:fs');
const changed = fs.readFileSync(0, 'utf8').split('\0').filter(Boolean);
const promotion = process.argv[2] === 'main';
const checks = ['web-entry'];
const scenarios = {
  castoff: ['src/core/', 'src/input/', 'src/voyage/', 'src/vessels/', 'src/world/', 'assets/vessels/'],
  'interface-input': [
    'src/input/', 'src/ui/voyage-pause.js', 'src/voyage/state.js', 'src/voyage/simulation.js',
    'src/startup/frame-loop.js', 'src/voyage/anchorage.js', 'src/navigation/pilotage.js'
  ],
  'chart-share': ['src/navigation/', 'src/views/chart.html', 'src/styles/chart.css'],
  'save-archive': ['src/storage/', 'src/journal/'],
  'fish-take': ['src/fishing/', 'src/wildlife/', 'assets/wildlife/'],
  'harbour-freight': ['src/harbour/'],
  'weather-survey': [
    'src/harbour/contracts.js', 'src/harbour/contracts/', 'src/harbour/contract-catalog.js',
    'src/harbour/weather-survey.js', 'src/harbour/port-office.js', 'src/views/port-office.html',
    'src/storage/save-archive.js'
  ],
  'camp-voyage': ['src/camping/', 'src/render/scene/camp.js', 'assets/camp/'],
  'harbour-scene': ['src/render/', 'src/shaders/', 'assets/coast/', 'assets/harbour/'],
  'sail-audio': ['src/audio/'],
  'community-bottles': ['backend/', 'src/community/']
};
for (const [name, inputs] of Object.entries(scenarios)) {
  const paths = [...inputs, 'tools/' + name + '-smoke.cjs'];
  if (promotion || paths.some(path => changed.some(file => path.endsWith('/') ? file.startsWith(path) : file === path))) {
    checks.push(name);
  }
}
process.stdout.write(JSON.stringify(checks));
