'use strict';

const locales = [
  {
    lang: 'zh-CN',
    prefix: '',
    short: '中文',
    label: '简体中文',
    ogLocale: 'zh_CN',
    brand: '孤帆 · LonelySail',
    skipLink: '跳至正文',
    homeLabel: '孤帆官网首页',
    mainNav: '主导航',
    gameCTA: '进入游戏',
    footerNav: '页脚导航',
    guideLabel: '游戏指南',
    feedbackLabel: '问题反馈',
    launchLabel: '启航',
    contentsLabel: '本页目录',
    languageLabel: '切换语言',
    pauseMotion: '暂停自动航行',
    playMotion: '播放自动航行',
    filmError: '预告片未能播放。',
    filmDirect: '直接打开预告片',
    notFound: '找不到这个页面',
    returnHome: '返回《孤帆》官网',
    pages: {
      '': {
        name: '孤帆',
        title: '孤帆 · LonelySail — 自由航海游戏',
        description: '古老的海图上，曾有如今已不存在的岛屿。驶向未知的海，或在风雨之外寻得安宁。查看实机预告、航海指南与开发手记。'
      },
      guide: {
        name: '航海指南',
        title: '航海指南 · 孤帆 LonelySail',
        description: '从第一次启航学起，查阅操舵、海图、垂钓、靠岸露营、存档和离线游玩的操作。',
        alt: '浅湾里，帆船的影子落在沙底。'
      },
      lore: {
        name: '海志',
        title: '海志 · 孤帆 LonelySail',
        description: '从起航港旧档里抄下的海：八片海的方位与气质、海边的日子和老规矩、提灯船队的旧事，以及几条沿岸流传的传说。',
        alt: '暮色中，一艘红帆船驶近月门岩的石拱。'
      },
      journal: {
        name: '开发日志',
        title: '开发日志 · 孤帆 LonelySail',
        description: '读《孤帆》的制作手记，了解鱼纹、首次启航界面和风剪松岛营地背后的设计。',
        alt: '木船停在海湾里，岸边立着一座灯塔。'
      },
      changelog: {
        name: '更新记录',
        title: '更新记录 · 孤帆 LonelySail',
        description: '查看《孤帆》官网、正式游戏和预生产试玩站的最新变化。',
        alt: '暮色中，一艘红帆船驶近月门岩的石拱。'
      },
      roadmap: {
        name: '路线图',
        title: '路线图 · 孤帆 LonelySail',
        description: '查看正式游戏已经上线的内容、正在试玩的改动，以及社区仍在讨论的提案。',
        alt: '绿光掠过双脊冰川上方的夜空。'
      },
      ost: {
        name: '原声集',
        title: '原声集 · 孤帆 LonelySail',
        description: '《孤帆》原声集第一辑的 14 首曲目、已有歌词和在航程中的用途。',
        alt: '暮色中，一艘红帆船驶近月门岩的石拱。',
        album: {
          heading: '孤帆原声集',
          coverAlt: '《孤帆》主主题曲 Sail On, Lone Sail 的封面。',
          edition: '第一辑 · 游戏原声',
          previewEdition: '第一辑 · 曲目预览',
          deck: '一盏舱灯，暴雨后的天光，一道没有名字的潮。十四首曲子，留给航程里那些不常遇见的时刻。',
          tracklist: '曲目表',
          about: '关于这张专辑',
          countLabel: '曲目数',
          durationLabel: '总时长',
          scoreNote: '这辑收录主主题曲和特定场景的配乐。日常航行的音乐由游戏实时生成，不在这张曲目表里。',
          previewNote: '此页仅展示曲目，暂不提供试听或下载。',
          listenNote: '点击曲目旁的播放键试听。默认不会加载音频。',
          vocal: '人声',
          instrumental: '器乐',
          lyricsLabel: '歌词（英文）',
          bilingualLyricsLabel: '歌词（中英双语）',
          syncedLyrics: '同步歌词',
          lyricsMissing: '暂无已确认的歌词。',
          playLabel: '播放：',
          pauseLabel: '暂停：',
          currentLabel: '当前曲目',
          playerLabel: '原声集播放器',
          playbackLabel: '播放模式',
          sequential: '顺序',
          shuffle: '随机',
          repeatOne: '单曲循环',
          closeLabel: '关闭播放器',
          playError: '这首曲子暂时无法播放。请重试或选择另一首。'
        }
      }
    }
  },
  {
    lang: 'en',
    prefix: 'en/',
    short: 'EN',
    label: 'English',
    ogLocale: 'en_US',
    brand: 'LonelySail',
    skipLink: 'Skip to content',
    homeLabel: 'LonelySail home',
    mainNav: 'Main navigation',
    gameCTA: 'Play now',
    footerNav: 'Footer navigation',
    guideLabel: 'Sailing guide',
    feedbackLabel: 'Report an issue',
    launchLabel: 'Set sail',
    contentsLabel: 'On this page',
    languageLabel: 'Change language',
    pauseMotion: 'Pause the sailing scene',
    playMotion: 'Play the sailing scene',
    filmError: 'The trailer could not be played.',
    filmDirect: 'Open the video directly',
    notFound: 'Page not found',
    returnHome: 'Return to LonelySail',
    pages: {
      '': {
        name: 'LonelySail',
        title: 'LonelySail — An open-sea sailing game',
        description: 'On old charts are islands that no longer exist. Sail into unknown waters or find a quiet anchorage. Watch the trailer and explore the sailing guide and development notes.'
      },
      guide: {
        name: 'Guide',
        title: 'Sailing Guide · LonelySail',
        description: 'Prepare for your first voyage. Learn to steer, read the chart, fish, camp ashore, back up your save and play offline.',
        alt: 'A sailboat casts its shadow on the sandy bottom of a clear lagoon.'
      },
      lore: {
        name: 'Sea Lore',
        title: 'Sea Lore · LonelySail',
        description: 'Copied from the old ledgers of Setsail Harbor: the eight seas and their character, life and customs on the coast, the Lantern Fleet, and a few legends told along the shore.',
        alt: 'A red-sailed boat approaches Moon Gate Arch at dusk.'
      },
      journal: {
        name: 'Devlog',
        title: 'Development Journal · LonelySail',
        description: 'Notes from the developers on giving each fish its own markings, getting the first voyage under way, and building a camp on Windswept Pine Island.',
        alt: 'A wooden boat rests in a harbor beneath a lighthouse.'
      },
      changelog: {
        name: 'Changelog',
        title: 'Changelog · LonelySail',
        description: 'Read the latest changes to the LonelySail website, the live game and the public playtest.',
        alt: 'A red-sailed boat approaches Moon Gate Arch at dusk.'
      },
      roadmap: {
        name: 'Roadmap',
        title: 'Roadmap · LonelySail',
        description: 'See what you can play today, what is in public testing and which ideas the community is still discussing.',
        alt: 'Green northern lights stretch across the night sky over Twin Ridge Glacier.'
      },
      ost: {
        name: 'Soundtrack',
        title: 'Original Soundtrack · LonelySail',
        description: 'Explore the fourteen tracks of the first LonelySail soundtrack, with available lyrics and the scenes they were written for.',
        alt: 'A red-sailed boat approaches Moon Gate Arch at dusk.',
        album: {
          heading: 'LonelySail Original Soundtrack',
          coverAlt: 'Cover art for the LonelySail main theme, Sail On, Lone Sail.',
          edition: 'First edition · Original score',
          previewEdition: 'First edition · Tracklist preview',
          deck: 'A lamp in the cabin. First light after a storm. A tide with no name. Fourteen pieces for the moments that stay with you after a voyage.',
          tracklist: 'Tracklist',
          about: 'About this album',
          countLabel: 'Tracks',
          durationLabel: 'Running time',
          scoreNote: 'This collection brings together the main theme and pieces written for particular scenes. The game generates its everyday sailing music separately, so it isn’t included here.',
          previewNote: 'This page is a tracklist only. Audio and downloads aren’t available here yet.',
          listenNote: 'Use the play button beside a track to listen. Audio only loads when requested.',
          vocal: 'Vocals',
          instrumental: 'Instrumental',
          lyricsLabel: 'Lyrics',
          syncedLyrics: 'Synchronized lyrics',
          lyricsMissing: 'Lyrics are not available for this track yet.',
          playLabel: 'Play: ',
          pauseLabel: 'Pause: ',
          currentLabel: 'Selected track',
          playerLabel: 'Soundtrack player',
          playbackLabel: 'Playback mode',
          sequential: 'In order',
          shuffle: 'Shuffle',
          repeatOne: 'Repeat one',
          closeLabel: 'Close player',
          playError: 'This track couldn’t play. Try again or choose another track.'
        }
      }
    }
  },
  {
    lang: 'ja',
    prefix: 'ja/',
    short: '日本語',
    label: '日本語',
    ogLocale: 'ja_JP',
    brand: '孤帆 · LonelySail',
    skipLink: '本文へ移動',
    homeLabel: '「孤帆」公式サイトのトップ',
    mainNav: 'メインナビゲーション',
    gameCTA: '出航する',
    footerNav: 'フッターナビゲーション',
    guideLabel: '航海ガイド',
    feedbackLabel: '不具合を報告',
    launchLabel: '出航する',
    contentsLabel: 'このページの目次',
    languageLabel: '言語を切り替える',
    pauseMotion: '背景の航海シーンを一時停止',
    playMotion: '背景の航海シーンを再生',
    filmError: '予告編を再生できませんでした。',
    filmDirect: '動画を直接開く',
    notFound: 'ページが見つかりません',
    returnHome: '「孤帆」公式サイトに戻る',
    pages: {
      '': {
        name: '孤帆',
        title: '孤帆 · LonelySail — 風にまかせて帆走するブラウザゲーム',
        description: '古い海図に残る、今はもう存在しない島々。未知の海へ、あるいは静かな錨地へ。プレイ映像、航海ガイド、開発手記をご覧ください。'
      },
      guide: {
        name: '航海ガイド',
        title: '航海ガイド · 孤帆 LonelySail',
        description: '初めての出航から、操舵、海図の読み方、釣り、島でのキャンプまで。セーブデータのバックアップとオフラインでの遊び方も紹介します。',
        alt: '澄んだ入り江の砂底に帆船の影が映っている。'
      },
      lore: {
        name: '海誌',
        title: '海誌 · 孤帆 LonelySail',
        description: '起航港の古い帳面から書き写した海の話。八つの海の方角と気質、海辺の暮らしとしきたり、提灯船団の昔話、沿岸に伝わる言い伝え。',
        alt: '夕暮れの月門岩に、赤い帆を張った船が近づいている。'
      },
      journal: {
        name: '開発日誌',
        title: '開発日誌 · 孤帆 LonelySail',
        description: '一匹ずつ異なる魚の模様、最初の出航画面、風に吹かれる松の島のキャンプ。開発者が制作の裏側を綴ります。',
        alt: '灯台の立つ港に木造の船が浮かんでいる。'
      },
      changelog: {
        name: '更新履歴',
        title: '更新履歴 · 孤帆 LonelySail',
        description: '「孤帆」公式サイトとゲームの正式版、公開テスト版に加わった変更を確認できます。',
        alt: '夕暮れの月門岩に、赤い帆を張った船が近づいている。'
      },
      roadmap: {
        name: 'ロードマップ',
        title: 'ロードマップ · 孤帆 LonelySail',
        description: 'いま遊べること、公開テスト中の変更、コミュニティで話し合われている今後の提案を紹介します。',
        alt: '双稜氷河の上に緑色のオーロラが広がっている。'
      },
      ost: {
        name: '音楽',
        title: 'オリジナルサウンドトラック · 孤帆 LonelySail',
        description: '「孤帆」サウンドトラック第1集の全14曲。公開済みの歌詞と、各曲を想定した航海の場面を紹介します。',
        alt: '夕暮れの月門岩に、赤い帆を張った船が近づいている。',
        album: {
          heading: '孤帆 サウンドトラック',
          coverAlt: '「孤帆」のメインテーマ、Sail On, Lone Sail のジャケット。',
          edition: '第1集 · ゲーム音楽',
          previewEdition: '第1集 · 曲目プレビュー',
          deck: '船室の灯、嵐の後の光、名もない潮。航海が終わっても心に残る場面のための十四曲です。',
          tracklist: '収録曲',
          about: 'このアルバムについて',
          countLabel: '曲数',
          durationLabel: '総再生時間',
          scoreNote: 'メインテーマと、特定の場面のために書いた曲を集めました。ふだんの帆走中に流れる音楽はゲーム内で生成されるため、ここには含まれません。',
          previewNote: 'このページでは曲目のみを紹介しています。試聴とダウンロードにはまだ対応していません。',
          listenNote: '曲の再生ボタンを押すと音源が読み込まれ、再生されます。',
          vocal: 'ボーカル',
          instrumental: 'インストゥルメンタル',
          lyricsLabel: '歌詞（英語）',
          syncedLyrics: '同期歌詞',
          lyricsMissing: 'この曲の歌詞は未掲載です。',
          playLabel: '再生：',
          pauseLabel: '一時停止：',
          currentLabel: '選択中の曲',
          playerLabel: 'サウンドトラックプレーヤー',
          playbackLabel: '再生モード',
          sequential: '順番に再生',
          shuffle: 'シャッフル',
          repeatOne: '1曲リピート',
          closeLabel: 'プレーヤーを閉じる',
          playError: 'この曲を再生できませんでした。もう一度試すか、別の曲を選んでください。'
        }
      }
    }
  }
];

module.exports = {locales};
