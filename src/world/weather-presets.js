// The weather a player, a scene or a story passage can ask for by name. Plain data, so the
// build can check story content against it without a page.
export const rlyehFront = { name: '雾海风涌', labelKey: 'freeWeatherFogBank', f: { storm: .47, cover: .96, fog: .97, calm: .66 } };
export const OVR = [
  { name: '晴朗', labelKey: 'freeWeatherClear', f: { storm: 0, cover: 0.18, fog: 0, calm: 0 } },
  { name: '无风', labelKey: 'freeWeatherCalm', f: { storm: 0, cover: 0.35, fog: 0, calm: 1 } },
  { name: '暴雨', labelKey: 'freeWeatherDownpour', f: { storm: 1, cover: 1, fog: 0, calm: 0, windOffset: -8 } },
  { name: '浓雾', labelKey: 'freeWeatherThickFog', f: { storm: 0, cover: .52, fog: 1, calm: .27, swellOffset: .43 } },
  { name: '阴天', labelKey: 'freeWeatherOvercast', f: { storm: .08, cover: .93, fog: 0, calm: 0 } },
  rlyehFront,
  { name: '小雨', labelKey: 'freeWeatherLightRain', f: { storm: .49, cover: .72, windOffset: -8 } },
  { name: '中雨', labelKey: 'freeWeatherModerateRain', f: { storm: .61, cover: .84, windOffset: -7.5 } },
  { name: '大雨', labelKey: 'freeWeatherHeavyRain', f: { storm: .76, cover: .95, windOffset: -7, electric: .5 } },
  { name: '雷暴', labelKey: 'freeWeatherThunderstorm', f: { storm: .86, cover: 1, windOffset: -3, electric: 1 } },
  { name: '风暴', labelKey: 'freeWeatherStorm', f: { storm: .64, cover: .96, windOffset: 9, swellOffset: 2.3 } },
  { name: '大风', labelKey: 'freeWeatherStrongWind', f: { storm: 0, cover: .42, windOffset: 11.5 } },
  { name: '微风', labelKey: 'freeWeatherLightBreeze', f: { storm: 0, cover: .20, calm: .70 } },
  { name: '晨间薄雾', labelKey: 'freeWeatherMorningMist', f: { storm: 0, cover: .36, fog: .32, calm: .20 } },
  { name: '雾中长涌', labelKey: 'freeWeatherFogSwell', f: { storm:.13, cover:.76, fog:1, calm:.27, windOffset:1.7, swellOffset:.9 } },
];
