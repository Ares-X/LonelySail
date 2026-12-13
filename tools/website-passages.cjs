'use strict';

// Hours after 24 continue into the following morning.
const passages = [
  {
    id: 'polar', from: 21, to: 28,
    shot: {route:'polar-night', fair:'微风', wet:'阴天', blend:[0,.29], orbit:-29, distance:21, pitch:.015},
    text: {
      'zh-CN': {name: '极光之夜', alt: '永夜的三根桅杆与黑帆映在极光下的冰川前'},
      en: {name: 'Aurora at sea', alt: 'The three masts and black sails of Evernight stand against a glacier beneath the northern lights'},
      ja: {name: '極夜のオーロラ', alt: 'オーロラに照らされた氷河の前に、永夜号の三本のマストと黒い帆が浮かぶ'}
    }
  },
  {
    id: 'tempest', from: 6, to: 16,
    shot: {route:'squall-passage', fair:'大风', wet:'风暴', blend:[.55,1], orbit:-46, distance:21, pitch:.07},
    text: {
      'zh-CN': {name: '风暴海峡', alt: '风暴掀起白浪，永夜迎着长涌航行'},
      en: {name: 'Gale in Storm Strait', alt: 'Evernight pitches into long swells streaked with whitecaps'},
      ja: {name: '嵐の海峡', alt: '白波が砕ける大きなうねりに向かって、永夜号が進む'}
    }
  },
  {
    id: 'dusk', from: 16.5, to: 19.75,
    shot: {route:'06', fair:'晴朗', wet:'阴天', blend:[0,.44], orbit:-37, distance:20, pitch:.04},
    text: {
      'zh-CN': {name: '月门岩日落', alt: '暮色里的月门岩映衬着永夜的三桅黑帆'},
      en: {name: 'Sunset at Moon Gate', alt: 'The black sails of Evernight pass Moon Gate Arch at dusk'},
      ja: {name: '月門岩の夕暮れ', alt: '夕暮れの月門岩を背に、永夜号の黒い帆が並ぶ'}
    }
  },
  {
    id: 'squall', from: 14, to: 22,
    shot: {route:'04', fair:'大雨', wet:'雷暴', blend:[.68,1], orbit:44, distance:21, pitch:.06},
    text: {
      'zh-CN': {name: '灯岬雷雨', alt: '暴雨斜落，远处的闪电照亮永夜前方的海面'},
      en: {name: 'Thunder off Beacon Cape', alt: 'Rain sweeps across Evernight as distant lightning lights the sea ahead'},
      ja: {name: '灯岬沖の雷雨', alt: '永夜号に雨が吹きつけ、遠くの稲妻が行く手の海を照らす'}
    }
  },
  {
    id: 'lagoon', from: 8, to: 15.5,
    shot: {route:'glass-lagoon', fair:'微风', wet:'晨间薄雾', blend:[0,.72], orbit:46, distance:19, pitch:.24, dx:-14, dz:8, speed:2.4},
    text: {
      'zh-CN': {name: '白沙浅湾', alt: '永夜驶过清澈的浅湾，黑帆映在蓝绿色海面上'},
      en: {name: 'Glass Lagoon', alt: 'Evernight sails through clear turquoise lagoon water'},
      ja: {name: '白砂の入り江', alt: '永夜号が青緑色に透き通る入り江を進む'}
    }
  }
].map(passage => ({
  ...passage,
  poster: 'assets/discover/pearl-' + passage.id + '.webp',
  replay: 'assets/discover/' + passage.id + '-passage.mp4'
}));

module.exports = {passages};
