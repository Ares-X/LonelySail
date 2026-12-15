// The resource declarations of a WGSL module, read the same way by both GPU backends (src/render/gpu.js) and the
// WebGL2 limit check (tools/wgsl-glsl.cjs).
// Sizes and offsets follow WGSL's own rules, which is how the translated modules read their uniform blocks.
function typeLayout(type, structs) {
  let m;
  if (/^[fiu]32$/.test(type)) return {align:4, size:4, scalar:type, count:1};
  if ((m = /^vec([234])<([fiu]32)>$/.exec(type))) return {align:m[1] === '2' ? 8 : 16, size:4 * m[1], scalar:m[2], count:+m[1]};
  if ((m = /^mat([234])x([234])<f32>$/.exec(type))) {
    const column = typeLayout(`vec${m[2]}<f32>`), stride = Math.ceil(column.size / column.align) * column.align;
    return {align:column.align, size:stride * m[1], scalar:'f32', count:+m[2], columns:+m[1], stride};
  }
  if ((m = /^array<(.+), (\d+)>$/.exec(type))) {
    const element = typeLayout(m[1], structs), stride = Math.ceil(element.size / element.align) * element.align;
    return {align:element.align, size:stride * m[2], scalar:element.scalar, element, length:+m[2], stride};
  }
  // An array element the translation padded to a 16-byte stride (tools/webgpu/translate.cjs): a vec4 in a struct
  // named after the element it stands for, whose value fills the leading components.
  if ((m = /^Padded_(?:(vec2)_)?([fiu]32)$/.exec(type))) return {...typeLayout(m[1] ? `${m[1]}<${m[2]}>` : m[2]), align:16, size:16};
  // A struct: its members in order, at 16-byte alignment, which is what a uniform buffer asks of a struct (and of the
  // member that follows it). Three's lights are arrays of these.
  if (structs[type]) {
    let offset = 0;
    const fields = structs[type].split('\n').map(line => {
      const [, name, memberType] = /^\s*(\w+): (.+),$/.exec(line), layout = typeLayout(memberType, structs);
      offset = Math.ceil(offset / layout.align) * layout.align;
      const field = {name, layout, offset};
      offset += layout.size;
      return field;
    });
    return {align:16, size:Math.ceil(offset / 16) * 16, fields};
  }
  throw Error('WGSL uniform type not handled: ' + type);
}
// A struct member, or each element of an array of structs, becomes one uniform per field under the dotted name WebGL
// reported: "directionalLights[0].direction". Fields that are structs or arrays of structs expand in turn.
function flatten({name, layout, offset}) {
  if (layout.fields) return layout.fields.flatMap(field => flatten({name:`${name}.${field.name}`, layout:field.layout, offset:offset + field.offset}));
  if (layout.element?.fields) return Array.from({length:layout.length}, (_, i) => flatten({name:`${name}[${i}]`, layout:layout.element, offset:offset + i * layout.stride})).flat();
  return [{name, layout, offset}];
}
// The resource declarations of one module: uniform blocks with their members, textures, samplers.
function reflect(code) {
  const structs = {}, bindings = [];
  for (const m of code.matchAll(/^struct (\w+) \{\n([\s\S]*?)\n\}/gm)) structs[m[1]] = m[2];
  for (const m of code.matchAll(/@group\((\d+)\) @binding\((\d+)\)\s+var(<uniform>)? (\w+): ([^;]+);/g)) {
    const entry = {group:+m[1], binding:+m[2], name:m[4], type:m[5]};
    if (m[3]) {
      let offset = 0, align = 1;
      entry.members = structs[entry.type].split('\n').map(line => {
        const [, name, type] = /^\s*(\w+): (.+),$/.exec(line), layout = typeLayout(type, structs);
        offset = Math.ceil(offset / layout.align) * layout.align;
        const member = {name:name.replace(/(\d)_$/, '$1'), layout, offset}; // naga appends "_" to names ending in a digit
        offset += layout.size; align = Math.max(align, layout.align);
        return member;
      }).flatMap(flatten);
      entry.size = Math.ceil(offset / align) * align;
    }
    bindings.push(entry);
  }
  return bindings;
}

export { reflect };
