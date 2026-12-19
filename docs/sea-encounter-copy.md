# 海上见闻：英文、日文追加文案

[#92 文案评审](https://github.com/Ares-X/LonelySail/issues/92#issuecomment-7773193293)的 A、B 两组，与 `sea-encounter-text.js` 的中文选项 1、2 顺序相同；选项 0 保留现役原句。这里不翻译角色名称或其他 HUD 文案。此表保留当时审过的 A、B 两稿。游戏的中英文提示现由 `src/i18n/sea-encounters.{zh,en}.js` 管理（部分英文已润色）；日文仅留作参考，不参与构建。

```json
{
  "bow-dolphins": {
    "en": [
      {"clue":"Something’s keeping pace in the water alongside.","near":"A dolphin is easiest to catch in the glass when it clears the bow wave."},
      {"clue":"A few shapes under the water are matching the boat’s pace.","near":"The next glimpse may be in the bow wave."}
    ],
    "ja": [
      {"clue":"船べりの波に、何かがついてきている。","near":"イルカが船首の波から出たときが撮りどきだ。"},
      {"clue":"水の下に、船と同じ速さで進む影がいくつかある。","near":"次に姿を見せるなら、船首の波のあたりだ。"}
    ]
  },
  "passing-shower": {
    "en": [
      {"clue":"A patch of sea ahead has gone grey. Rain is moving across it.","near":"If you’re heading through, take in a little sail first."},
      {"clue":"There’s rain in the distance, moving with the wind.","near":"Shorten sail a little before deciding whether to cross it."}
    ],
    "ja": [
      {"clue":"前の海が一部だけ灰色だ。雨の帯が横切っていく。","near":"雨の中へ入るなら、先に帆を少し小さくしておくといい。"},
      {"clue":"遠くの雨が、風に乗ってゆっくり流れている。","near":"帆を少し小さくしてから、抜けるかどうか決めよう。"}
    ]
  },
  "drift-wreck": {
    "en": [
      {"clue":"Half a mast is leaning above the waves. The hull is already awash.","near":"Go around the side and take a look at the stern."},
      {"clue":"A bit of hull shows between the swells, with a mast leaning over it.","near":"If you want a plank, slow down and come alongside."}
    ],
    "ja": [
      {"clue":"波の上に傾いた帆柱が半分だけ見える。船体はもう水をかぶっている。","near":"脇を回って、船尾を見てみよう。"},
      {"clue":"うねりの間から船べりがのぞく。帆柱が斜めに残っている。","near":"板を外すなら、速度を落として横につけよう。"}
    ]
  },
  "drift-crate": {
    "en": [
      {"clue":"A crate is bobbing in the swell with a loop of rope trailing from it.","near":"The hook can reach once we’re slow and the crate is alongside."},
      {"clue":"The swell has lifted one corner of a wooden lid.","near":"The loop is the bit to catch when the crate comes alongside."}
    ],
    "ja": [
      {"clue":"波間に木箱が浮いていて、縄の輪を引いている。","near":"速度を落とし、箱が舷側に来れば鉤が届く。"},
      {"clue":"うねりが木の蓋の角を持ち上げた。","near":"舷側に来たとき、狙うのは縄の輪だ。"}
    ]
  },
  "passing-packet": {
    "en": [
      {"clue":"A mail boat is coming the other way.","near":"Once it’s within sixty metres, you can call across."},
      {"clue":"That vessel coming the other way is carrying the post.","near":"If you want word on the waters ahead, you’ll need to be within calling distance."}
    ],
    "ja": [
      {"clue":"前から郵便船が来る。","near":"六十メートル以内なら、声をかけられる。"},
      {"clue":"向こうから来るのは郵便船だ。","near":"この先の海の様子を聞くには、声が届くところまで寄る必要がある。"}
    ]
  },
  "passing-whale": {
    "en": [
      {"clue":"A whale is passing through these waters.","near":"You’ll get a better look if its back breaks the surface."},
      {"clue":"There’s a whale out there. No need to chase it.","near":"With the glass low over the water, you might catch it surfacing."}
    ],
    "ja": [
      {"clue":"この辺りをクジラが通っている。","near":"背が水面に出れば、姿がよく見える。"},
      {"clue":"この水域にクジラがいる。無理に追うことはない。","near":"望遠鏡を水面に向けていれば、浮いてくるところを見られるかもしれない。"}
    ]
  },
  "flying-fish-pass": {
    "en": [
      {"clue":"A flash of silver crossed the water.","near":"If a flying fish jumps again, look for it just above the waves."},
      {"clue":"Something flashed on the back of a wave and was gone.","near":"The glass can stay on this patch of water; only a fish above it will show in the shot."}
    ],
    "ja": [
      {"clue":"水面を銀色の光がかすめた。","near":"トビウオがまた跳ねれば、波の上で撮れる。"},
      {"clue":"波の背が一瞬光って、すぐに消えた。","near":"この水面を望遠鏡に収めておくと、魚が跳ねたときに撮れる。"}
    ]
  },
  "feeding-terns": {
    "en": [
      {"clue":"A few terns keep turning back over the same patch of water.","near":"Watch where they dive. There’s a school below."},
      {"clue":"Those terns have turned back and are flying low again.","near":"They’re diving in one spot. Come in slowly if you want a better look."}
    ],
    "ja": [
      {"clue":"何羽かのアジサシが、前方の同じ水面を行き来している。","near":"飛び込むところを見よう。その下に魚の群れがいる。"},
      {"clue":"アジサシが引き返してきて、また水面すれすれを飛んでいる。","near":"どの鳥も同じところに飛び込む。よく見たいなら、ゆっくり寄ってみよう。"}
    ]
  },
  "unmoored-lantern": {
    "en": [
      {"clue":"A little lantern frame shows between the swells.","near":"The frame is easier to make out from closer by."},
      {"clue":"A lantern is adrift, showing briefly as the swell falls.","near":"You can record it if you bring the lantern into the glass."}
    ],
    "ja": [
      {"clue":"うねりの間から、小さなランタンの枠がのぞく。","near":"近くからなら、ランタンの枠がよく見える。"},
      {"clue":"ランタンが漂っている。波が落ちると、ちらりと見える。","near":"記録するなら、ランタンを望遠鏡に収める。"}
    ]
  }
}
```
