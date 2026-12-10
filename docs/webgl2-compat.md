# WebGL2 兼容版
正常游戏仍使用原生 WebGPU 和 WGSL，不把 GLSL、第二套程序或它的海面资源放入默认加载队列或 Service Worker 安装清单。网页没有 WebGPU、无法取得 adapter/device 时另开同源、按内容寻址的 WebGL2 页面；也能从启航页选择“WebGL2 兼容版”，或访问 `?renderer=webgl2`。单页里只有一个渲染器，不根据 UA、显卡名称或 FPS 自动来回切换；一旦开始航行，不会因下载、普通脚本错误或设备丢失擅自更换航簿。失败后的兼容入口是手动选项，`?renderer=webgpu` 可强制留在正式版。

独立稳定入口是 `/compat/`。此前安装的旧版 Service Worker 会用旧首页响应 `/?renderer=webgl2`；尚未更新首页的玩家应直接打开 `/compat/`，不需要清缓存或删进度。此入口只指向本次发布的带哈希兼容页。

兼容版是冻结在 `5d56a383d966a319b7b0bdd0f1c87bae5ffb8678` 的可操作 WebGL2 游戏，不包含该版本之后增加的开局、内容或画质。玩家进入时明确看到“独立航簿”：本版的本机进度、IndexedDB、广播、临时船位及备份格式与正式版分开，不互相导入或覆盖，也不启用社区 API、统计与旧 Service Worker。兼容页和正式页共享内容相同的已校验媒体，港口、海图、操船仍使用旧版的实际游戏逻辑。

`npm ci` 只在构建机下载本仓库指定提交，package-lock 钉住 tarball 完整性；不会运行线上旧站或在玩家浏览器转译着色器。构建从该提交的源码临时生成版本，复用项目正式素材和 Three 依赖。固定低档：画布像素预算 640×360、8-bit 颜色、无 MSAA、96 个海面方位段、两级辉光。不是核显稳定性保证；A721 十分钟/三十分钟连续航行和原 iPhone 的真实测试必须分别记录，不能以软件渲染代替。

`npm run build` 生成 `dist/index.html`、独立兼容网页以及两份可分别下载的完整离线 HTML；旧设备可直接下载 `/download/lonelysail-webgl2.html` 并从 file:// 打开。正常单文件不携带重复旧游戏，若需从正常文件内切换，请把两份下载放在同一个目录。孤立的兼容网页不抢占默认应用缓存，离线请使用相应下载。

检查：先运行 `npm run build`，再运行 `node tools/webgl2-fallback-check.cjs`。该检查通过正式网页点击启航、操作方向键，读取舵角；分别打开离线文件，并在当前应用的 Service Worker 控制下验证正常航簿哨兵不变。
如需复测有旧缓存的升级路径，把此前未改动版本的正式产物目录传给 `WEBGL2_PREVIOUS_DIST=/path/to/old/dist node tools/webgl2-fallback-check.cjs previous`。测试先实际安装旧 SW，保持同一浏览器上下文，换成新服务器产物，然后从 `/compat/` 直接启航。
