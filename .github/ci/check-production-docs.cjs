// Checks the release notes of <candidate> against the commit production is really running.
// Neither the tip of main nor its last successful workflow run is that commit: documents and the
// website reach main without a deployment.
'use strict';

const {execFileSync, spawnSync} = require('node:child_process');
const path = require('node:path');
const {changeKind} = require('./change-kind.cjs');

const output = (command, args) => execFileSync(command, args, {encoding:'utf8', stdio:['ignore', 'pipe', 'inherit']});

// Newest first. A replaced deployment turns inactive but keeps its success in the status history.
function lastDeployed(api) {
  const deployments = api('deployments?environment=cloudflare-production&per_page=30');
  const live = deployments.find(({id}) => api('deployments/' + id + '/statuses?per_page=100')
    .some(status => status.state === 'success'));
  if (!live) throw Error('查不到成功的 cloudflare-production 部署，无法确定上一个正式版本。');
  return live.sha;
}

function main() {
  const repository = process.env.GITHUB_REPOSITORY;
  const [candidate] = process.argv.slice(2);
  if (!repository || !candidate) throw Error('用法：GITHUB_REPOSITORY=<owner/repo> node .github/ci/check-production-docs.cjs <发布候选版本>');
  const base = lastDeployed(endpoint => JSON.parse(output('gh', ['api', 'repos/' + repository + '/' + endpoint])));
  const head = output('git', ['rev-parse', '--verify', candidate + '^{commit}']).trim();
  console.log('上一个正式版本：' + base);
  if (base === head) return console.log('重新部署当前正式版本，不查发布说明。');
  // Only documents or the website since then: the game is the same version under a newer commit.
  const changed = output('git', ['diff', '--name-only', '--no-renames', '-z', base, head]).split('\0').filter(Boolean);
  if (changeKind(changed) !== 'game') return console.log('游戏与上一个正式版本相同，不查发布说明。');
  const checker = path.join(__dirname, '../../tools/check-release-docs.cjs');
  process.exitCode = spawnSync(process.execPath, [checker, base, head], {stdio:'inherit'}).status ?? 1;
}

module.exports = {lastDeployed};
if (require.main === module) {
  try { main(); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
