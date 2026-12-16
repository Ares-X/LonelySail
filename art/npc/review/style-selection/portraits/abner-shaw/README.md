# 艾布纳·肖（Abner Shaw）｜单张静态立绘增补

[看 #322 原设、#903 原层与新稿的 96 像素头像及半身对照](side-by-side-review.jpg)。本组只交一张独立透明半身和四份尺寸导出，不修改既有演员或接入游戏。

- 身份对照是[项目原设 #322](https://github.com/Ares-X/LonelySail/blob/402f6cc921ef5113d585964c406c47587084997f/art/npc/references/322/01-character-standard.png)左下旧名「沈木」；原设只在审稿比较图中用于看造型，不裁片交付。已定露丝、港务员、哈蒂仅作油绘画感与光色参考。保留乱侧分、短厚胡须、自然偏笑、宽肩卷袖以及磨旧深褐帆布围裙。
- 已从 [#903 原制作稿](https://github.com/Ares-X/LonelySail/pull/903)实渲旧 0°/±43° 头部 96/192 作为对照，隔离调用其原头、颈、围裙得到一张比较用透明半身；均未动原演出，也不把软件 Skia CPU 对照当 Chromium 像素或三维验收。新图在 96 像素仍区分发束、眉须与轻笑，192×256 下能看围裙、卷袖和宽肩。
- FFmpeg 先解码，预乘 alpha 等面积抽样。原 PNG 字节保留；独立半身四侧实体（alpha ≥128）为 0。1× 半身实体范围 x=9–182，以 0 起计。头像只裁新 PNG 自己的头肩窗 (164,0,754,754)。比较 JPEG 不用来重新编码 PNG。
- 现役船坞只有维修、改装功能页；[作者第一篇设计](https://github.com/Ares-X/LonelySail/blob/51bb5fd25f79ab5ce2253f23876d8e20c9326d79/docs/story-design.md#L1033-L1038)才排可选修船时摸旧船肋，非现有游戏现场。192×256 审稿 PNG 为 86,246 B，超过[现役 story 入口要求](https://github.com/Ares-X/LonelySail/blob/51bb5fd25f79ab5ce2253f23876d8e20c9326d79/tools/story-content.cjs#L147-L152)的 65,536 B；不是运行时导出或游戏素材登记。

| 文件 | 尺寸 | 字节 | SHA-256 |
| --- | --- | ---: | --- |
| [透明半身母图](portrait-master.png) | 1086×1448 | 2,401,467 | `f1e5dff2a2f71db7852f95ad003278e47e18e81f1afdf20b688a947bd1cab494` |
| [头像 1×](avatar-96x96.png) | 96×96 | 20,328 | `28862ea7fa6011735d1e25a10bc3d325249aa8c2bd745abfa74f663dd764b80f` |
| [对话半身 1×](portrait-192x256.png) | 192×256 | 86,246 | `5df050d4ff448b311c141a40ced83b9ee1c1d9faa09bccc6ba220ed42f6236f4` |
| [头像 2×](avatar-192x192.png) | 192×192 | 77,165 | `015f2e5ba2b5729e10e9a8c67469492692457767cb0523fdc5235d65cfaf0207` |
| [对话半身 2×](portrait-384x512.png) | 384×512 | 335,138 | `b8600ff92044a7ce8eaf93270390998e68dbc67f7e065ea1a71217a3f48cc4c9` |

**未做/未验：** 四向设定、可编辑骨架与连续演出、正式对话框与设备、声音、游戏接入、发布。只供静态美术审稿。

Refs #805 · Agent: Dots / GPT-6.3 Astra Ultra
