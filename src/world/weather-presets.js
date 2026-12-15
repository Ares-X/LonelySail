// The weather a player, a scene or a story passage can ask for by name. Plain data, so the
// build can check story content against it without a page.
export const rlyehFront = { name: '雾海风涌', f: { storm: .47, cover: .96, fog: .97, calm: .66 } };
export const OVR = [
  { name: '晴朗', f: { storm: 0, cover: 0.18, fog: 0, calm: 0 } },
  { name: '无风', f: { storm: 0, cover: 0.35, fog: 0, calm: 1 } },
  { name: '暴雨', f: { storm: 1, cover: 1, fog: 0, calm: 0, windOffset: -8 } },
  { name: '浓雾', f: { storm: 0, cover: .52, fog: 1, calm: .27, swellOffset: .43 } },
  { name: '阴天', f: { storm: .08, cover: .93, fog: 0, calm: 0 } },
  rlyehFront,
  { name: '小雨', f: { storm: .49, cover: .72, windOffset: -8 } },
  { name: '中雨', f: { storm: .61, cover: .84, windOffset: -7.5 } },
  { name: '大雨', f: { storm: .76, cover: .95, windOffset: -7, electric: .5 } },
  { name: '雷暴', f: { storm: .86, cover: 1, windOffset: -3, electric: 1 } },
  { name: '风暴', f: { storm: .64, cover: .96, windOffset: 9, swellOffset: 2.3 } },
  { name: '大风', f: { storm: 0, cover: .42, windOffset: 11.5 } },
  { name: '微风', f: { storm: 0, cover: .20, calm: .70 } },
  { name: '晨间薄雾', f: { storm: 0, cover: .36, fog: .32, calm: .20 } },
  { name: '雾中长涌', f: { storm:.13, cover:.76, fog:1, calm:.27, windOffset:1.7, swellOffset:.9 } },
];
