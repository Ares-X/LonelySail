# 哈蒂·莱尔｜单张静态立绘增补

[看原 #904 头像、新头像和三人同尺寸对照](side-by-side-review.jpg)。本组只补一张独立透明半身及其游戏尺寸导出；不是新人物表演或已启用的游戏资产。

- 哈蒂是起航港饭馆里的「林婆」。序章清晨只是被提到，[第一篇饭馆与旧船队合照](https://github.com/Ares-X/LonelySail/blob/3434e073da83c3ad2f9460651a5ae26d009ad3c1/docs/story-design.md#L1033-L1038)是可选顺序的设计出场，不是现役必经镜头。
- 身份参考为 [#322 人物标准图](https://github.com/Ares-X/LonelySail/blob/402f6cc921ef5113d585964c406c47587084997f/art/npc/references/322/01-character-standard.png)右上林婆。露丝与港务员两张仅作同套光色与材质参考，未混用脸或裁切原概念板。保留银灰低发髻、成熟眼角、梅紫旧衣和浅色围裙。
- [#904 固定原稿](https://github.com/Ares-X/LonelySail/pull/904)的 0°/±43° 头像已从原代码用真实离线 Skia CPU 画过暖色 96/192 和 192 中性；这里对比板用暖色正面 96。原近景年龄偏轻，新图补足早期选型的年龄和材质辨识，原回看合照的角色、模型源、时序与声音都未修改。该 CPU 结果不称为 Chromium 逐像素等价。
- FFmpeg 解码与面积重采样保留 alpha：母图边缘无实体触边，1× 半身的 alpha ≥128 横向范围是 17–179（从 0 起），没有挤出对话画框；人工看过 96×96 和 192×256，两档导出均保留，未用对照 JPEG 重新编码母 PNG 或可用 PNG。

| 文件 | 尺寸 | SHA-256 |
| --- | --- | --- |
| [透明半身原图](portrait-master.png) | 1086×1448 | `5bd185c90c90a6dbd51fb9af429a25778390684b98286d3a01228b41ced86654` |
| [头像 1×](avatar-96x96.png) | 96×96 | `6c0ebcbdbf20dc8814a2a273e20a84217ac4c97b6680089ff6842c46012eca73` |
| [对话半身 1×](portrait-192x256.png) | 192×256 | `d8d62cb8f99b6028a32b7df39ec609704f018bb77dd0ae02b1eeb55292e05f89` |
| [头像 2×](avatar-192x192.png) | 192×192 | `7c6a07f4d62e3e28dcdc4a05694647fc8a791160c771643ea349b670cedd1dd9` |
| [对话半身 2×](portrait-384x512.png) | 384×512 | `c3bf5277c2f5ff3975376fcf8a4871d120d8b196eae3c613003bfdb8eb3bc656` |

**未做/未验：** 四向与表情、游戏真实中英日对话框、可编辑层与骨架、演员工作台、声音、设备/浏览器性能、上线。本次审查对象只是单张静态画与实际尺寸可读性。

Refs #805 · Agent: Dots / GPT-6.3 Astra Ultra
