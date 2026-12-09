'use strict';

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {Linter} = require('eslint');
const modules = require('./qa-bindings.cjs');

const names = new Set([...Object.values(modules).flatMap(list => list.split(' ')), 'RenderPassProfiler']);
const isNamespace = node => node?.type === 'Identifier' && node.name === 'sailQA' ||
  node?.type === 'MemberExpression' && node.object.name === 'window' && node.property.name === 'sailQA';

const knownBindings = {
  create(context) {
    function check(node, key) {
      if (key && !names.has(key)) {
        context.report({node, message:'Unknown browser probe "' + key + '". Check its module owner in tools/qa-bindings.cjs.'});
      }
    }
    return {
      MemberExpression(node) {
        if (isNamespace(node.object)) check(node.property, node.computed ? node.property.value : node.property.name);
      },
      VariableDeclarator(node) {
        if (node.id.type === 'ObjectPattern' && isNamespace(node.init)) {
          for (const property of node.id.properties) check(property,property.key?.name);
        }
      }
    };
  }
};

const linter = new Linter();
const errors = [];
for (const file of fs.readdirSync(__dirname).filter(file => file.endsWith('.cjs'))) {
  const source = fs.readFileSync(path.join(__dirname,file),'utf8');
  if (!/sailQA|playwright|\.(?:evaluate|waitForFunction)\(/.test(source) ||
      ['qa-bindings-check.cjs','web-entry-smoke.cjs'].includes(file)) continue;
  // The light-cycle comparison also opens unmodified, archived classic-script editions.
  const restricted = [...names].filter(name => file!=='light-cycle-review.cjs' || !['HAS_FLOAT','Storm'].includes(name));
  const reports = linter.verify(source,[{
    files:['**/*.cjs'],
    // Disable comments here belong to the project lint, not to this scan.
    linterOptions:{reportUnusedDisableDirectives:'off'},
    languageOptions:{ecmaVersion:'latest',sourceType:'commonjs'},
    plugins:{voyage:{rules:{'known-binding':knownBindings}}},
    rules:{'voyage/known-binding':'error','no-restricted-globals':['error',...restricted]}
  }],{filename:file});
  for (const message of reports) errors.push(file+':'+message.line+' '+message.message);
}
assert.deepEqual(errors,[],errors.join('\n'));
