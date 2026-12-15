'use strict';

// Proves tools/minify-wgsl.cjs leaves what the modules compute alone: every module in src/shaders/wgsl and its
// minified text go through naga to SPIR-V, and the two programs must agree up to the order of reads. Names do not
// reach SPIR-V; the ids and the order in which constants and types are declared are normalised away; pure
// instructions are compared as expression trees; a load is tied to the number of stores and calls before it, so a
// read may move among pure instructions but never past a write.
//   node tools/webgpu/minify-check.cjs [name-fragment]        needs naga and spirv-dis (brew install naga-cli spirv-tools)
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const {minify} = require('../minify-wgsl.cjs');
const {readModule, shippedPrograms} = require('../wgsl-sources.cjs');

const dir = path.resolve(__dirname, '../../src/shaders/wgsl');
const hash = (...parts) => crypto.createHash('sha1').update(parts.join('|')).digest('hex').slice(0, 12);
const effects = new Set(['OpStore', 'OpFunctionCall', 'OpImageWrite', 'OpControlBarrier', 'OpMemoryBarrier', 'OpKill', 'OpTerminateInvocation', 'OpCopyMemory']);
const terminators = new Set(['OpBranch', 'OpBranchConditional', 'OpSwitch', 'OpReturn', 'OpReturnValue', 'OpUnreachable', 'OpLoopMerge', 'OpSelectionMerge']);
const declarations = /^Op(?:Type|Constant|Undef)/;

function disassemble(wgslText, work) {
  fs.writeFileSync(path.join(work, 'm.wgsl'), wgslText);
  execFileSync('naga', [path.join(work, 'm.wgsl'), path.join(work, 'm.spv')], {stdio:'pipe'});
  return execFileSync('spirv-dis', ['--raw-id', '--no-header', path.join(work, 'm.spv')], {encoding:'utf8', maxBuffer:1 << 30}).split('\n').map(line => line.trim()).filter(Boolean).map(line => {
    const m = /^(%\d+) = (Op\w+)\s*(.*)$/.exec(line) ?? /^()(Op\w+)\s*(.*)$/.exec(line);
    return {result:m[1] || null, op:m[2], args:m[3]};
  });
}

// Functions that write only to their own variables, so a call to one is not a write.
function pureFunctions(instructions) {
  const functions = new Map();
  let current = null;
  for (const {result, op, args} of instructions) {
    if (op === 'OpFunction') functions.set(result, current = {locals:new Set(), chains:new Map(), stores:[], calls:[]});
    else if (!current) continue;
    else if (op === 'OpVariable') current.locals.add(result);
    else if (op === 'OpAccessChain' || op === 'OpInBoundsAccessChain') current.chains.set(result, args.split(' ')[1]);
    else if (op === 'OpStore') current.stores.push(args.split(' ')[0]);
    else if (op === 'OpFunctionCall') current.calls.push(args.split(' ')[1]);
    else if (op === 'OpFunctionEnd') current = null;
  }
  const memo = new Map();
  const pure = (id, stack = []) => {
    if (!memo.has(id)) {
      const f = functions.get(id);
      const ok = f.stores.every(target => { while (f.chains.has(target)) target = f.chains.get(target); return f.locals.has(target); }) &&
        f.calls.every(callee => !stack.includes(callee) && pure(callee, [...stack, id]));
      memo.set(id, ok);
    }
    return memo.get(id);
  };
  return id => functions.has(id) && pure(id);
}

function normalise(instructions) {
  const isPure = pureFunctions(instructions), global = new Map(), decorations = new Map(), items = [], variables = [];
  for (const {op, args} of instructions) {
    if (op === 'OpDecorate' || op === 'OpMemberDecorate') {
      const [target, rest] = [args.split(' ')[0], args.slice(args.indexOf(' ') + 1)];
      (decorations.get(target) ?? decorations.set(target, []).get(target)).push((op === 'OpMemberDecorate' ? 'm' : '') + rest);
    }
  }
  const spell = (args, env, defined) => args.replace(/%\d+/g, id => env.get(id) ?? global.get(id) ?? 'fwd-' + (defined?.get(id) ?? '?'));
  let inFunction = false, env, epoch, parameters, variableCount, labels, defined;
  instructions.forEach(({result, op, args}, at) => {
    if (op === 'OpFunction') {
      inFunction = true; env = new Map(); epoch = parameters = variableCount = 0;
      labels = 0; defined = new Map();
      for (let i = at; instructions[i].op !== 'OpFunctionEnd'; i++) {
        if (instructions[i].op === 'OpLabel') env.set(instructions[i].result, hash('label', labels++));
        if (instructions[i].result) defined.set(instructions[i].result, instructions[i].op);
      }
      items.push('fn ' + spell(args, env, defined));
    } else if (!inFunction) {
      if (declarations.test(op)) global.set(result, hash(op, spell(args, env ?? new Map()), op === 'OpTypeStruct' ? (decorations.get(result) ?? []).sort() : ''));
      else if (op === 'OpVariable') { global.set(result, hash('global', spell(args, new Map()), (decorations.get(result) ?? []).sort())); variables.push(global.get(result)); }
      else if (op === 'OpEntryPoint' || op === 'OpExecutionMode') items.push(op + ' ' + args.replace(/%\d+/g, id => global.get(id) ?? 'f'));
    } else if (op === 'OpFunctionEnd') { inFunction = false; items.push('end'); }
    else if (op === 'OpLabel') items.push('label ' + env.get(result));
    else {
      const text = spell(args, env, defined);
      if (op === 'OpFunctionParameter') env.set(result, hash('parameter', parameters++, text));
      else if (op === 'OpVariable') env.set(result, hash('local', variableCount++, text));
      else if (op === 'OpLoad') env.set(result, hash('load', text, epoch));
      else if (op === 'OpFunctionCall' && isPure(args.split(' ')[1])) env.set(result, hash('call', text));
      else if (effects.has(op)) { epoch++; items.push(op + ' ' + text); if (result) env.set(result, hash('effect', epoch, op, text)); }
      else if (terminators.has(op) || !result) items.push(op + ' ' + text);
      else env.set(result, hash(op, text));
    }
  });
  return {variables:variables.sort(), items};
}

function checkModule(file, work) {
  const original = readModule(dir, file);
  const a = normalise(disassemble(original, work)), b = normalise(disassemble(minify(original), work));
  if (JSON.stringify(a.variables) !== JSON.stringify(b.variables)) return 'the module-level variables differ';
  const at = a.items.findIndex((item, i) => item !== b.items[i]);
  if (at >= 0 || a.items.length !== b.items.length) return `the programs diverge at item ${at} of ${a.items.length}/${b.items.length}`;
  return null;
}

function main() {
  const filter = process.argv[2] ?? '', work = fs.mkdtempSync(path.join(os.tmpdir(), 'minify-check-'));
  let failed = 0, checked = 0;
  try {
    for (const file of Object.keys(shippedPrograms(dir).modules).filter(name => name.includes(filter))) {
      const problem = checkModule(file, work);
      checked++;
      if (problem) { failed++; console.log(`${file}: ${problem}`); }
    }
  } finally { fs.rmSync(work, {recursive:true, force:true}); }
  console.log(`${checked} modules compared, ${failed} differ`);
  process.exit(failed ? 1 : 0);
}

if (require.main === module) main();
