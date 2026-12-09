import globals from 'globals';

// The website observer imports the same modules, so evaluating one must not reach into the page.
const noImportTimeDom = {
  create(context) {
    return {'Program:exit'() {
      const scope = context.sourceCode.scopeManager.globalScope;
      for (const name of ['document', 'window', 'localStorage']) {
        for (const {identifier:node} of scope.set.get(name)?.references ?? []) {
          if (node.parent.operator === 'typeof') continue;
          const deferred = context.sourceCode.getAncestors(node)
            .some(outer => /Function/.test(outer.type) && outer.parent.callee !== outer);
          if (!deferred) context.report({node, message:`${name} 在导入时被访问；放进由入口调用的函数里。`});
        }
      }
    }};
  }
};

const randomDraw = '用 core/voyage-seed.js 的 voyageRandom，或照 wildlife/seabirds.js 建独立随机流，种子试航才能复现。';

const fixedWait = '固定等待在慢机器上会偶发失败。等事件或状态（page.waitForFunction、tools/game-ready.cjs）；' +
  '确实要让时间流逝时，用 eslint-disable-next-line 写明原因。';

export default [{
  files: ['src/**/*.js'],
  languageOptions: {
    ecmaVersion: 2022,
    sourceType: 'module',
    globals: globals.browser
  },
  rules: {
    'no-undef': ['error', {typeof: true}],
    'no-unused-vars': ['error', {ignoreRestSiblings: true, caughtErrors: 'none'}],
    'no-import-assign': 'error',
    'no-global-assign': 'error'
  }
}, {
  files: ['src/**/*.js'],
  // Page scripts that run on their own, and the two modules that own page elements.
  ignores: ['src/startup/{cover,cover-state,web-entry,web-analytics,departure-passages,spectator-cover}.js',
    'src/render/context.js', 'src/voyage/routes.js'],
  plugins: {sail: {rules: {'no-import-time-dom': noImportTimeDom}}},
  rules: {'sail/no-import-time-dom': 'error'}
}, {
  files: ['src/**/*.js'],
  // The stream itself, plus network retry jitter and the loading-screen passage,
  // which must not consume the voyage sequence.
  ignores: ['src/core/voyage-random.js', 'src/community/encounter-network.js', 'src/startup/departure-passages.js'],
  // Seeding a private stream, `Math.random() * 0x100000000`, is the one direct draw allowed.
  rules: {'no-restricted-syntax': ['error',
    {selector: ":not(BinaryExpression[right.value=4294967296]) > CallExpression[callee.object.name='Math'][callee.property.name='random']",
      message: randomDraw},
    {selector: ":not(CallExpression) > MemberExpression[object.name='Math'][property.name='random']", message: randomDraw}
  ]}
}, {
  files: ['src/**/*.js'],
  // An empty catch hides the cause and gets copied. Handle the error once at the boundary that owns it.
  // These files predate the rule; the list only shrinks.
  ignores: ['src/{community/encounter-network,fishing/angling,fishing/catch-journal,fishing/school-ecology,harbour/fish-market}.js',
    'src/{startup/cover,startup/departure-passages,startup/graphics-recovery,storage/account-records,ui/hud}.js',
    'src/voyage/{cabin,position,survival}.js'],
  rules: {'no-empty': ['error', {allowEmptyCatch: false}]}
}, {
  files: ['tools/*-smoke.cjs'],
  rules: {'no-restricted-syntax': ['error',
    {selector: "CallExpression[callee.property.name='waitForTimeout']", message: fixedWait},
    {selector: "NewExpression[callee.name='Promise'] CallExpression[callee.name='setTimeout'][arguments.0.type='Identifier'][arguments.1.value>=200]",
      message: fixedWait},
    {selector: "CallExpression[callee.name=/^(sleep|pause|delay)$/][arguments.0.value>=200]", message: fixedWait}
  ]}
}];
