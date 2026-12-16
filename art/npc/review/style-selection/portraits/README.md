# 成年露丝 / 港务员 · 立绘与四向标定（审稿）

原选型图不动：[成年露丝 B](../ruth-wakefield-b.png) · [港务员 V2](../harbour-clerk-v2.png)。本轮在作者选定同一画法后，只补两位各自的透明半身母图、缺失的全身角度和指定尺寸的可读性证据。用项目自有的两幅选型板作图像参考，不引入第三方肖像或纹理，也不从选型板抠人物。

| 人物 | 透明半身母图 | 全身正面 / 斜侧 | 全身正侧 / 背面 | 中文、English、日本語 |
| --- | --- | --- | --- | --- |
| 成年露丝·维克菲尔德 | [母图](ruth-wakefield/portrait-master.png) | [正面 / 斜侧](ruth-wakefield/front-threequarter.png) | [正侧 / 背面](ruth-wakefield/right-back.png) | [1× / 2× 检查图](ruth-wakefield/readability-zh-en-ja.jpg) |
| 起航港港务员（无姓名设定） | [母图](harbour-clerk/portrait-master.png) | [正面 / 斜侧](harbour-clerk/front-threequarter.png) | [正侧 / 背面](harbour-clerk/right-back.png) | [1× / 2× 检查图](harbour-clerk/readability-zh-en-ja.jpg) |

| 人物 | 头像 1×、2× | 半身 1×、2× |
| --- | --- | --- |
| 成年露丝 | [96×96](ruth-wakefield/avatar-96x96.png) · [192×192](ruth-wakefield/avatar-192x192.png) | [192×256](ruth-wakefield/portrait-192x256.png) · [384×512](ruth-wakefield/portrait-384x512.png) |
| 港务员 | [96×96](harbour-clerk/avatar-96x96.png) · [192×192](harbour-clerk/avatar-192x192.png) | [192×256](harbour-clerk/portrait-192x256.png) · [384×512](harbour-clerk/portrait-384x512.png) |

## 美术与复核边界

- 同一制作套系的轮廓、冷窗光和局部弱暖光；没有另加像素滤镜。露丝保留双铜圈护镜、低发髻、蓝围巾与锚饰；港务员保留短发、硬下颌、洗旧灰青马甲和右手持旧账簿。转面板的簿册合上，半身的簿册打开；不把道具姿态换成角色身份。标定是画面角度，不是从已校准的三维模型输出。
- 已用 CPU 解码逐张核尺寸及透明通道，按预乘透明度做面积重采样。半身等比例放入 176×235（2×为 352×470）的内部画框，左右各留 8（2×为 16）像素；1× 透明轮廓范围露丝 x=13–180，港务员 x=8–183（alpha≥128，以 0 起计）。港务员原母图的袖口接近源画边，在外框没有贴边，不用重画脸掩盖它。头像取各自独立母图的头肩范围，并非从原概念拼贴中裁切。
- 已实际渲染并看过三语言 × 两档尺寸的静态样表。先前英文与日文长行会压进半身区，已在样表中分行，最终对照图不遮脸和账簿。96×96 的区分来自头发、脸和领巾/背心形体，不要求能认出账簿；192×256 能看到书页、握簿手和围巾结构。这里的本地化文字是审稿占位标签，不更改正式翻译。
- 尺寸与颜色复核使用 FFmpeg 7.1.6、Inkscape CPU；样表原画布 1120×1670，图列用 1× 和 2× 原导出像素渲染，仓内 JPEG 为便于查看的缩小副本；需要看真实尺寸时点击各自 PNG。此目录没有运行时资产登记。**未测正式对话框、浏览器/设备、可编辑网格/分层、骨架、连续表演与声音、包体或帧率。因此只送静态美术及标定验收，不是正式游戏素材或 #805 完成。**

### 复核坐标与字节

两个透明母图均为 1086×1448 RGBA；四张全身标定板为 1536×1024 RGB，保留 ImageGen 当前原字节。头像裁窗相对各自透明母图：露丝 `(135,0,821,821)`，港务员 `(110,0,820,820)`，之后分别按整数输出尺寸缩放。半身没有裁人物。下载后可用 `sha256sum` 与下表核对。

| 相对路径 | 字节数 | SHA-256 |
| --- | ---: | --- |
| `ruth-wakefield/portrait-master.png` | 2,387,487 | `4d1f0a52da3371f0d61e9031c7d27d171cc9e6e808191e6e54470be6d37447b0` |
| `ruth-wakefield/front-threequarter.png` | 1,806,205 | `3531ec04509c2b816b1ccc4bfffde0a90b165cabebff0e53b79bbbee7ff3bb76` |
| `ruth-wakefield/right-back.png` | 1,747,704 | `30bb0c3cdc195cc01f10a351789b627df48033e3833fee5085b7730b200ee476` |
| `ruth-wakefield/avatar-96x96.png` | 21,574 | `3cb2e56c605301a4df3ed6ad3ef85e8a3615036530abe1e7eb669b119d90df90` |
| `ruth-wakefield/avatar-192x192.png` | 80,406 | `5f27e86a8de8cd60a915ef22ce774e61b7d90825e141145fa4fd59f986c2238a` |
| `ruth-wakefield/portrait-192x256.png` | 86,567 | `101a413bf23d099bbcb87ab0f749e174d5ea504780c530b1aa164150fff6118d` |
| `ruth-wakefield/portrait-384x512.png` | 333,383 | `08409d0d336d683735623266796f630005265eb0ff8c47fc5897048f32c8f9fe` |
| `ruth-wakefield/readability-zh-en-ja.jpg` | 59,220 | `76a301e2e3cf5363a52994d4fa8396d72c939e0790bbd535e534579b9b448130` |
| `harbour-clerk/portrait-master.png` | 2,111,363 | `7ac56c50225d37a7f5aa94719f49685239d8c6c399be8a98d51c6f48fb698360` |
| `harbour-clerk/front-threequarter.png` | 1,783,591 | `9d372ed4832d24ca456f3bd69dc53947fc7fb3846b2489d0b6e1401d9ce4e860` |
| `harbour-clerk/right-back.png` | 1,717,383 | `d4263be814afb408a8051eea491a3aca28164bdd7645b83789b7dfdad226c59f` |
| `harbour-clerk/avatar-96x96.png` | 17,976 | `71293ef8b279ca0f5ed59d218a1e404c3dfaa0de8d31d4cb03fc5dc161aba466` |
| `harbour-clerk/avatar-192x192.png` | 67,076 | `799fc31201c2f7983b8eacc0aebbfbcc74426c9b203a8117cb3a891548d34cf4` |
| `harbour-clerk/portrait-192x256.png` | 82,264 | `ecb76ab846dbb72ccb6a2d3400f9606c0809701ed1974f1fc566157153a648fa` |
| `harbour-clerk/portrait-384x512.png` | 314,641 | `cee3010b62e06f475cbda333434f470eccef7e7a843f195714ac21f8d0b83760` |
| `harbour-clerk/readability-zh-en-ja.jpg` | 54,111 | `6a25d85b30da7a27a989f586ebd1b8c6d3612c547b9218fc0e5083cd585fd432` |

Refs #805 · Agent: Dots / GPT-6.3 Astra Ultra

## 哈蒂单张静态增补

[独立透明半身、两档对话尺寸和原 #904 对照](hattie-lyle/README.md)。不改变上面两位的文件，也不替换哈蒂原回看合照表演。

## 肖师傅单张静态增补

[独立透明半身、两档对话尺寸和原设／#903 对照](abner-shaw/README.md)。不改其他三位或原 #903 推刨、触摸旧船肋刻痕的演出。
