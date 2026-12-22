'use strict';

// Build-time size reduction for the machine-translated WGSL modules (src/shaders/wgsl). naga writes every read of
// a variable as a `let _eN = x;` of its own; three steps make the text small without changing what it computes:
//   1. inlineLets: a let that is read once, by the very next statement, is written into that statement;
//   2. rename: functions, their parameters and local variables get short names. Modules shipped together give a function
//      of one name one short name, so a function they share comes out as the same text in each;
//   3. whitespace and comments go.
// Declarations outside the functions (structs, bindings, private variables) and each entry point's header keep
// their text and lines, because src/render/gpu.js and tools/webgpu/diagnose.cjs read the resource layout and the
// vertex inputs from them. tools/webgpu/minify-check.cjs compares naga's SPIR-V for a module and its minified text.

const tokenPattern = new RegExp([
  /\s+/, /\/\/[^\n]*/, /\/\*[\s\S]*?\*\//,
  /0[xX][0-9a-fA-F]*\.?[0-9a-fA-F]*(?:[pP][+-]?\d+)?[iufh]?/,
  /(?:\d+\.\d*|\.\d+|\d+)(?:[eE][+-]?\d+)?[iufh]?/,
  /[A-Za-z_]\w*/,
  /->|&&|\|\||<<|>>|<=|>=|==|!=|\+\+|--|[-+*/%&|^]=|[\s\S]/
].map(part => part.source).join('|'), 'y');

function classify(text) { return /^[A-Za-z_]/.test(text) ? 'id' : /^\.?\d/.test(text) ? 'num' : 'op'; }
const make = text => ({text, kind:classify(text)});

// Tokens with their text, kind and start offset.
function tokenize(source) {
  const tokens = [];
  tokenPattern.lastIndex = 0;
  while (tokenPattern.lastIndex < source.length) {
    const start = tokenPattern.lastIndex, [text] = tokenPattern.exec(source);
    if (!/^\s|^\/[/*]/.test(text)) tokens.push({text, start, kind:classify(text)});
  }
  return tokens;
}

// Tokens glued back together, with a space only where the two would otherwise read as different tokens.
function join(tokens) {
  let out = '';
  tokens.forEach((token, i) => {
    if (i) {
      tokenPattern.lastIndex = 0;
      const previous = tokens[i - 1].text;
      // A bare /* is not a complete comment for tokenPattern, but starts one in the emitted source.
      if (previous === '/' && (token.text === '*' || token.text === '/') ||
          tokenPattern.exec(previous + token.text)[0] !== previous) out += ' ';
    }
    out += token.text;
  });
  return out;
}

const opens = {'(':')', '[':']', '{':'}'};
// Index of the token that closes the group opened at `at`.
function closing(tokens, at) {
  for (let depth = 0, i = at; i < tokens.length; i++) {
    const text = tokens[i].text;
    if (text === '(' || text === '[' || text === '{') depth++;
    else if ((text === ')' || text === ']' || text === '}') && --depth === 0) return i;
  }
  throw Error('unbalanced group');
}

// The top-level functions: token indexes of `fn`, of the `{` that opens the body and of its closing `}`.
function functionsOf(tokens) {
  const functions = [];
  for (let i = 0, depth = 0; i < tokens.length; i++) {
    const text = tokens[i].text;
    if (depth === 0 && text === 'fn') {
      let open = i, paren = 0;
      while (!(tokens[open].text === '{' && paren === 0)) {
        open++;
        if (tokens[open].text === '(') paren++; else if (tokens[open].text === ')') paren--;
      }
      const close = closing(tokens, open);
      const entry = tokens[i - 2]?.text === '@' && ['vertex', 'fragment', 'compute'].includes(tokens[i - 1].text);
      functions.push({fn:i, open, close, entry, name:tokens[i + 1].text});
      i = close;
    } else if (text === '{') depth++;
    else if (text === '}') depth--;
  }
  return functions;
}

/* ---------------- 1. inline the lets that are read once, by the next statement ---------------- */

// A block's statements. Simple ones are token lists ending in `;`. `if`, `switch`, `loop`, `continuing` and bare
// blocks hold nested blocks; `for` and `while` (naga writes none) are kept as they are.
function parseBlock(tokens, from, to) {
  const statements = [];
  for (let p = from; p < to;) {
    const word = tokens[p].text;
    if (word === 'if') {
      const parts = [];
      for (;;) {
        const open = (function find(i) { for (let paren = 0; ; i++) { if (tokens[i].text === '(') paren++; else if (tokens[i].text === ')') paren--; else if (tokens[i].text === '{' && !paren) return i; } })(p);
        const close = closing(tokens, open);
        parts.push({head:tokens.slice(p, open), block:parseBlock(tokens, open + 1, close)});
        p = close + 1;
        if (tokens[p]?.text !== 'else') break;
        p++;
        if (tokens[p].text !== 'if') { const bare = closing(tokens, p); parts.push({head:null, block:parseBlock(tokens, p + 1, bare)}); p = bare + 1; break; }
      }
      statements.push({type:'if', parts});
    } else if (word === 'loop' || word === 'continuing' || word === '{') {
      const open = word === '{' ? p : p + 1, close = closing(tokens, open);
      statements.push({type:'block', head:tokens.slice(p, open), block:parseBlock(tokens, open + 1, close)});
      p = close + 1;
    } else if (word === 'switch') {
      let open = p;
      while (tokens[open].text !== '{') open++;
      const close = closing(tokens, open), cases = [];
      for (let q = open + 1; q < close;) {
        let brace = q;
        while (tokens[brace].text !== '{') brace++;
        const end = closing(tokens, brace);
        cases.push({head:tokens.slice(q, brace), block:parseBlock(tokens, brace + 1, end)});
        q = end + 1;
      }
      statements.push({type:'switch', head:tokens.slice(p, open), cases, tail:tokens[close]});
      p = close + 1;
    } else if (word === 'for' || word === 'while') {
      let open = p;
      while (tokens[open].text !== '{') open++;
      const close = closing(tokens, open);
      statements.push({type:'raw', tokens:tokens.slice(p, close + 1)});
      p = close + 1;
    } else {
      let end = p;
      while (tokens[end].text !== ';') end += opens[tokens[end].text] ? closing(tokens, end) - end + 1 : 1;
      statements.push({type:'simple', tokens:tokens.slice(p, end + 1)});
      p = end + 1;
    }
  }
  return statements;
}

function emitBlock(statements) {
  const out = [];
  for (const s of statements) {
    if (s.type === 'simple' || s.type === 'raw') out.push(...s.tokens);
    else if (s.type === 'block') out.push(...s.head, make('{'), ...emitBlock(s.block), make('}'));
    else if (s.type === 'if') s.parts.forEach((part, i) => {
      if (i) out.push(make('else'));
      out.push(...(part.head ?? []), make('{'), ...emitBlock(part.block), make('}'));
    });
    else { out.push(...s.head, make('{')); for (const c of s.cases) out.push(...c.head, make('{'), ...emitBlock(c.block), make('}')); out.push(make('}')); }
  }
  return out;
}

// Where a statement evaluates expressions that run exactly once, right where the statement stands.
function headOf(statement) {
  if (statement.type === 'simple') return statement.tokens.length && statement.tokens[0].text !== 'break' ? statement.tokens : null;
  if (statement.type === 'if') return statement.parts[0].head;
  if (statement.type === 'switch') return statement.head;
  return null;
}

// An expression that needs no parentheses to stand in an operand position: a name, number or group followed by
// member accesses, indexes and calls.
function isAtomic(tokens) {
  let i = 0;
  if (tokens[0].text === '(' ) i = closing(tokens, 0) + 1;
  else if (tokens[0].kind === 'id' || tokens[0].kind === 'num') {
    i = 1;
    if (tokens[0].kind === 'id' && /^(?:vec[234]|mat[234]x[234]|array)$/.test(tokens[0].text) && tokens[1]?.text === '<') {
      for (let depth = 0; ; i++) { if (tokens[i].text === '<') depth++; else if (tokens[i].text === '>' && --depth === 0) { i++; break; } }
    }
  } else return false;
  while (i < tokens.length) {
    if (tokens[i].text === '.' && tokens[i + 1]?.kind === 'id') i += 2;
    else if (tokens[i].text === '[' || tokens[i].text === '(') i = closing(tokens, i) + 1;
    else return false;
  }
  return true;
}

// Inlines, within one function body, each `let _eN = init;` that is read once, by the statement right after it.
// What is moved is only a read: no call of a function of the module and no address-of. If the next statement calls
// one of the module's functions, the init may only read what no callee can change: values, uniforms, locals whose
// address is never taken. The moved read keeps its place relative to the other lets, so the order of evaluation
// stays the same.
function inlineBody(tokens, context) {
  const {userFunctions, privates} = context;
  const body = parseBlock(tokens, 1, tokens.length - 1);
  const uses = new Map(), addressed = new Set(), pointerNames = new Set();
  tokens.forEach((token, i) => {
    if (token.kind !== 'id' || tokens[i - 1]?.text === '.') return;
    uses.set(token.text, (uses.get(token.text) ?? 0) + 1);
    if (tokens[i - 1]?.text === '&') addressed.add(token.text);
  });
  context.pointerParameters?.forEach(name => pointerNames.add(name));
  const callsUser = list => list.some((token, i) => token.kind === 'id' && userFunctions.has(token.text) && list[i + 1]?.text === '(') || list.some(token => token.text === '&');
  const moveSafe = (init, next) => {
    if (init.some((token, i) => token.text === '&' || token.kind === 'id' && userFunctions.has(token.text) && init[i + 1]?.text === '(')) return false;
    if (!callsUser(next)) return true;
    return init.every((token, i) => token.kind !== 'id' || init[i - 1]?.text === '.' || !(privates.has(token.text) || addressed.has(token.text) || pointerNames.has(token.text)));
  };
  function visit(statements) {
    for (const s of statements) {
      if (s.type === 'if') s.parts.forEach(part => visit(part.block));
      else if (s.type === 'switch') s.cases.forEach(c => visit(c.block));
      else if (s.type === 'block') visit(s.block);
    }
    for (let i = statements.length - 2; i >= 0; i--) {
      const s = statements[i], target = headOf(statements[i + 1]);
      if (s.type !== 'simple' || s.tokens[0].text !== 'let' || !target || !/^_e\d+$/.test(s.tokens[1].text) || s.tokens[2].text !== '=') continue;
      const name = s.tokens[1].text, init = s.tokens.slice(3, -1);
      if (uses.get(name) !== 2) continue;
      const at = target.findIndex((token, j) => token.text === name && target[j - 1]?.text !== '.');
      // The right side of && and || runs only sometimes: a read moved there would not run where it used to.
      if (at < 0 || target.slice(0, at).some(token => token.text === '&&' || token.text === '||') || !moveSafe(init, target)) continue;
      // The lets that stay in front of this statement were read earlier; keep them ahead of it.
      const wrapped = isAtomic(init) ? init : [make('('), ...init, make(')')];
      target.splice(at, 1, ...wrapped);
      statements.splice(i, 1);
    }
  }
  visit(body);
  return [tokens[0], ...emitBlock(body), tokens[tokens.length - 1]];
}

// The module with the single-use lets written into the statements that read them.
function inlineLets(source) {
  const tokens = tokenize(source), functions = functionsOf(tokens);
  const userFunctions = new Set(functions.map(f => f.name)), privates = new Set();
  tokens.forEach((token, i) => { if (token.text === 'private' && tokens[i - 1]?.text === '<') privates.add(tokens[i + 3].text); });
  let out = '', end = 0;
  for (const f of functions) {
    out += source.slice(end, tokens[f.open].start);
    const params = new Set();
    for (let i = f.fn + 2, paren = 0; i < f.open; i++) {
      if (tokens[i].text === '(') paren++; else if (tokens[i].text === ')') paren--;
      else if (paren === 1 && tokens[i].kind === 'id' && tokens[i + 1].text === ':' && /^ptr\b/.test(tokens[i + 2].text)) params.add(tokens[i].text);
    }
    const body = inlineBody(tokens.slice(f.open, f.close + 1), {userFunctions, privates, pointerParameters:params});
    out += join(body);
    end = tokens[f.close].start + 1;
  }
  return out + source.slice(end);
}

/* ---------------- 2 and 3. short names, no whitespace ---------------- */

// New names: single letters, then a letter and a digit, then longer. Functions use capitals and locals lower case,
// so the two never meet; names the module already uses and the scalar and matrix type names are skipped.
const typeLike = /^(?:[fiu]\d+|mat\d.*|vec\d.*)$/;
function nameStream(avoid, capitals) {
  const first = capitals ? 'ABCDEFGHIJKLMNOPQRSTUVWXYZ' : 'abcdefghijklmnopqrstuvwxyz', rest = 'abcdefghijklmnopqrstuvwxyz0123456789', digits = '0123456789';
  const generated = (function* () {
    for (const a of first) yield a;
    for (const a of first) for (const b of digits) yield a + b;
    for (const a of first) for (const b of rest) for (const c of digits) yield a + b + c;
    for (const a of first) for (const b of rest) for (const c of rest) for (const d of digits) yield a + b + c + d;
  })();
  return () => {
    for (;;) {
      const {value} = generated.next();
      if (!avoid.has(value) && !typeLike.test(value)) return value;
    }
  };
}

// Which identifiers a rename may touch: not a member name after a dot, not an attribute or its arguments.
function plainNames(tokens) {
  const plain = tokens.map(token => token.kind === 'id');
  tokens.forEach((token, i) => {
    if (token.text === '.') plain[i + 1] = false;
    if (token.text === '@') {
      plain[i + 1] = false;
      if (tokens[i + 2]?.text === '(') for (let j = i + 3, depth = 1; depth > 0; j++) {
        if (tokens[j].text === '(') depth++; else if (tokens[j].text === ')') depth--; else plain[j] = false;
      }
    }
  });
  return plain;
}

// What a function declares for itself: parameters (`name:` in its header) unless it is an entry point, and its let, var and const names.
function localsOf(tokens, {fn, open, close, entry}) {
  const names = new Set();
  if (!entry) for (let i = fn + 2, paren = 0; i < open; i++) {
    if (tokens[i].text === '(') paren++; else if (tokens[i].text === ')') paren--;
    else if (paren === 1 && tokens[i].kind === 'id' && tokens[i + 1].text === ':') names.add(tokens[i].text);
  }
  for (let i = open; i < close; i++) {
    if (!['let', 'var', 'const'].includes(tokens[i].text)) continue;
    let j = i + 1;
    if (tokens[j].text === '<') for (let depth = 0; ; j++) {
      if (tokens[j].text === '<') depth++; else if (tokens[j].text === '>' && --depth === 0) { j++; break; }
    }
    names.add(tokens[j].text);
  }
  return names;
}

// A module's tokens, its functions with the names each declares, and the names a rename must not take: used outside the
// functions, or inside one that does not declare them (the functions' own names too).
function read(source) {
  const tokens = tokenize(source), plain = plainNames(tokens), functions = functionsOf(tokens);
  const inside = new Array(tokens.length).fill(null);
  for (const f of functions) {
    f.locals = localsOf(tokens, f);
    for (let i = f.fn; i <= f.close; i++) inside[i] = f;
  }
  const taken = new Set();
  tokens.forEach((token, i) => {
    if (token.kind !== 'id' || (i > 0 && tokens[i - 1].text === '.')) return;
    if (!inside[i] || !plain[i] || !inside[i].locals.has(token.text)) taken.add(token.text);
  });
  return {source, tokens, plain, functions, taken};
}

// One short name for every function name in the modules, and the names no local may take in any of them.
function shareNames(modules) {
  const taken = new Set(modules.flatMap(module => [...module.taken])), functionName = nameStream(taken, true), names = new Map();
  for (const {functions} of modules) for (const f of functions) if (!f.entry && !names.has(f.name)) names.set(f.name, functionName());
  return {names, forLocals:new Set([...taken, ...names.values()])};
}

// The new text of each token.
function rename({tokens, plain, functions}, {names, forLocals}) {
  const own = new Set(functions.filter(f => !f.entry).map(f => f.name)), text = tokens.map(token => token.text);
  for (const f of functions) {
    const uses = new Map();
    for (let i = f.fn; i <= f.close; i++) if (plain[i] && f.locals.has(tokens[i].text)) uses.set(tokens[i].text, (uses.get(tokens[i].text) ?? 0) + 1);
    const next = nameStream(forLocals, false), renamed = new Map();
    for (const [name] of [...uses].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))) renamed.set(name, next());
    for (let i = f.fn; i <= f.close; i++) {
      if (!plain[i]) continue;
      const name = tokens[i].text;
      if (renamed.has(name)) text[i] = renamed.get(name);
      else if (own.has(name) && !f.locals.has(name)) text[i] = names.get(name);
    }
  }
  return text;
}

function renameAndStrip(module, shared) {
  const {source, tokens, functions} = module, text = rename(module, shared);
  const renamed = tokens.map((token, i) => ({...token, text:text[i]}));
  // Outside the functions the text keeps its lines, minus comments, indentation, trailing blanks and empty lines.
  const outside = (from, to) => source.slice(from, to).replace(/\/\/[^\n]*/g, '').replace(/^[ \t]+|[ \t]+$/gm, '').replace(/\n{2,}/g, '\n').replace(/^\n+/, '');
  const parts = [];
  let end = 0;
  for (const f of functions) {
    parts.push(outside(end, tokens[f.fn].start).replace(/\n*$/, '\n'));
    // An entry point's header stays on one line as written, the rest of the body follows on the next.
    parts.push(f.entry ? source.slice(tokens[f.fn].start, tokens[f.open].start + 1) : join(renamed.slice(f.fn, f.open + 1)));
    parts.push('\n' + join(renamed.slice(f.open + 1, f.close + 1)) + '\n');
    end = tokens[f.close].start + 1;
  }
  parts.push(outside(end, source.length));
  return parts.join('').replace(/\n{2,}/g, '\n');
}

// The sources, in order, of modules that ship together.
function minifyAll(sources) {
  const modules = sources.map(source => read(inlineLets(source))), shared = shareNames(modules);
  return modules.map(module => renameAndStrip(module, shared));
}
const minify = source => minifyAll([source])[0];

module.exports = {minify, minifyAll};
