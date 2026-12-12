// The player's system as the browser describes it, for the telemetry report (#435): operating system and browser with
// versions, processor, memory and display. Chromium gives exact versions through user-agent client hints; Safari and
// Firefox only through the user-agent string, where macOS stays frozen at 10.15.7. Nothing here identifies the player.
import { adapterInfo, graphics } from '../render/context.js';

// What the user-agent string says. Every match is optional: the string is the browser's own text.
const SYSTEMS = [['Windows', /Windows NT ([\d.]+)/], ['iOS', /(?:iPhone|CPU) OS ([\d_]+)/], ['macOS', /Mac OS X ([\d_.]+)/],
  ['Android', /Android ([\d.]+)/], ['ChromeOS', /CrOS/], ['Linux', /Linux/]];
// Edge and Opera also say Chrome, and Chrome also says Safari: the more specific names come first.
const BROWSERS = [['Edge', /Edg\/([\d.]+)/], ['Opera', /OPR\/([\d.]+)/], ['Firefox', /Firefox\/([\d.]+)/],
  ['Chrome', /Chrome\/([\d.]+)/], ['Safari', /Version\/([\d.]+).*Safari/]];
function firstMatch(list, ua) {
  for (const [name, pattern] of list) {
    const match = pattern.exec(ua);
    if (match) return {name, version:match[1]?.replaceAll('_', '.') ?? null};
  }
  return {name:null, version:null};
}
// What the user-agent string says: the browser's own text, so any part may be missing.
const fromUserAgent = ua => ({os:firstMatch(SYSTEMS, ua), browser:firstMatch(BROWSERS, ua)});

// Chromium's client hints, asked once at load. The answer arrives within a frame or two; until then the report uses the string.
let hints = null;
navigator.userAgentData?.getHighEntropyValues(['platformVersion', 'architecture', 'bitness', 'fullVersionList'])
  .then(values => { hints = values; }, () => { hints = null; });   // refused: keep the user-agent string

function fromHints(h, parsed) {
  const brand = h.fullVersionList.find(({brand}) => /Edge|Opera|Chrome/.test(brand) && !/Chromium/.test(brand))
    || h.fullVersionList.find(({brand}) => brand === 'Chromium');
  // On Windows a platform version of 13 or more is Windows 11.
  const version = h.platform === 'Windows' ? (parseInt(h.platformVersion) >= 13 ? '11' : '10') + ` (${h.platformVersion})` : h.platformVersion;
  return {os:{name:h.platform === 'macOS' || h.platform === 'Windows' ? h.platform : h.platform || parsed.os.name, version:version || parsed.os.version},
    browser:brand ? {name:brand.brand.replace(/^Google /, '').replace(/^Microsoft /, ''), version:brand.version} : parsed.browser,
    architecture:h.architecture || null, bitness:h.bitness || null};
}

function system() {
  const parsed = fromUserAgent(navigator.userAgent), described = hints ? fromHints(hints, parsed) : {...parsed, architecture:null, bitness:null};
  const media = query => matchMedia(query).matches;
  return {source:hints ? 'client-hints' : 'user-agent', os:described.os.name, osVersion:described.os.version,
    browser:described.browser.name, browserVersion:described.browser.version,
    architecture:described.architecture, bitness:described.bitness, mobile:navigator.userAgentData?.mobile ?? /Mobi|iPhone|Android/.test(navigator.userAgent),
    cpuCores:navigator.hardwareConcurrency ?? null, memoryGB:navigator.deviceMemory ?? null,
    screen:{width:screen.width, height:screen.height, colorDepth:screen.colorDepth},
    colorGamut:media('(color-gamut: rec2020)') ? 'rec2020' : media('(color-gamut: p3)') ? 'p3' : 'srgb', hdr:media('(dynamic-range: high)')};
}

// The limits that decide what the renderer can do, beside the full feature list.
const LIMITS = ['maxTextureDimension2D', 'maxTextureArrayLayers', 'maxBufferSize', 'maxStorageBufferBindingSize', 'maxUniformBufferBindingSize',
  'maxBindGroups', 'maxSampledTexturesPerShaderStage', 'maxStorageBuffersPerShaderStage', 'maxColorAttachmentBytesPerSample',
  'maxComputeWorkgroupStorageSize', 'maxComputeInvocationsPerWorkgroup'];
// WebGL2 has extensions and its own limits instead.
const GL_LIMITS = ['MAX_TEXTURE_SIZE', 'MAX_ARRAY_TEXTURE_LAYERS', 'MAX_UNIFORM_BLOCK_SIZE', 'MAX_FRAGMENT_UNIFORM_BLOCKS', 'MAX_TEXTURE_IMAGE_UNITS',
  'MAX_SAMPLES', 'MAX_DRAW_BUFFERS'];
function gpuCapabilities() {
  const {api, gl, device, adapter, canvasFormat} = graphics;
  if (api === 'webgl2') return {fallbackAdapter:adapterInfo.isFallbackAdapter, canvasFormat, features:gl.getSupportedExtensions().sort(),
    limits:Object.fromEntries(GL_LIMITS.map(name => [name, gl.getParameter(gl[name])]))};
  return {fallbackAdapter:adapter.info.isFallbackAdapter ?? null, canvasFormat,
    features:[...device.features].sort(), adapterFeatures:[...adapter.features].sort(),
    limits:Object.fromEntries(LIMITS.map(name => [name, device.limits[name]])),
    wgslLanguageFeatures:[...navigator.gpu.wgslLanguageFeatures ?? []].sort()};
}

// What changes how fast the same GPU runs: the battery (laptops slow the GPU on it), whether the browser would pick another
// adapter for low power (a second GPU) and the window against the screen. The battery and the second adapter
// are asked asynchronously, when the panel opens and again before a diagnosis; until then they are null.
let probed = {battery:null, lowPowerAdapter:null, probedAt:null};
const describe = info => info && {vendor:info.vendor, architecture:info.architecture, device:info.device, description:info.description};
const sameAdapter = (a, b) => ['vendor', 'architecture', 'device', 'description'].every(key => a[key] === b[key]);
async function probeEnvironment() {
  const [battery, lowPower] = await Promise.all([
    navigator.getBattery?.().then(b => ({charging:b.charging, level:Math.round(b.level * 100) / 100}), () => null) ?? null,
    navigator.gpu?.requestAdapter({powerPreference:'low-power'}).then(found => describe(found?.info), () => null) ?? null]);
  probed = {battery, lowPowerAdapter:lowPower, probedAt:Math.round(performance.now())};
}
// Intel's integrated parts are named by generation; its discrete Arc cards are Xe-HPG. Apple's GPUs share the system memory.
function integrated(info) {
  if (info.vendor === 'apple') return true;
  if (info.vendor === 'intel') return !/hpg|alchemist|battlemage/.test(info.architecture);
  return null;
}
function environment() {
  const current = describe(adapterInfo), other = probed.lowPowerAdapter;
  return {battery:probed.battery, integratedGpu:integrated(adapterInfo),
    secondAdapter:other && !sameAdapter(current, other) ? other : null, lowPowerSameAdapter:other ? sameAdapter(current, other) : null,
    window:{width:innerWidth, height:innerHeight, fullscreen:!!document.fullscreenElement, fillsScreen:innerWidth >= screen.width * .95 && innerHeight >= screen.height * .85},
    visible:!document.hidden, probedAt:probed.probedAt};
}

export { environment, gpuCapabilities, probeEnvironment, system };
