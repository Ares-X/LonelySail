# 克苏鲁 V2.1 · 已登记素材的接入样例

目标包：`art/studio/cthulhu/v2-1-fog/`，基准 `Ares-X/LonelySail@b270e3a6c52b9add60f51040ef9847a43adde294`。三个既有 GLB 保持原样，不随本样例复制。这个包只有控制器、消费验收和接入说明。不改素材目录开关，不登记成游戏正式资产。

| 档位 | 已有文件 | 面数 · 形变 | SHA-256 |
| --- | --- | --- | --- |
| 高 | `lod-0.glb` | 10,767 · 29 | `1c38286a97ed7d9c4d0dd0df8ab3812db86b2dfa8c85a7e3ae7aca06a64d7c87` |
| 中 | `model.glb` | 10,767 · 10 | `3eb1b8116ba6f6df7ddf3523fe69a01fd68eff6ab81440f02a24af60a5b8ac13` |
| 低 | `lod-2.glb` | 10,767 · 6 | `a34a7e3a11d82137edf9b47cee083866abb8e277ac3049657143cfec8d270dd3` |

三档网格相同。高／中／低实际只改变贴图和形变预算，不是减面级别。无额外 GLTF 解码器。共用 96 秒动画时间轴和带符号的头部控制；切换保证共享头部参数和时间相位连续，不保证不同形变基础的全身表面逐点相同。

## 用现有游戏 GLTF 解析层接线

```js
import { createAncientGod } from './source/ancient-god.mjs';
// 由宿主导入项目已有的 src/render/scene/gltf-resource.js:parseGLTF。
const loader = {
  async loadAsync(url) {
    const response = await fetch(url, { signal });
    if (!response.ok) throw new Error('古神素材读取失败: ' + response.status);
    return parseGLTF(await response.arrayBuffer());
  },
};
const god = await createAncientGod({
  loader,
  baseURL: encounterModelBaseURL,   // 服务端映射表：上表中的三个文件名
  signal,
  presence: 0,
  preset: { wingSpan: 120, submerge: 10 }, // 仅示例，最终由遭遇场景标定
});
scene.add(god.root);
god.setAnchor(worldX, worldZ, yawRadians);
god.setPresence(1);                // 0–1，按时间进出场，不直接产生游戏事件
// 游戏 tick，dt 是秒；只有宿主主动传 qualityCap 时才启用自动选档：
god.update(dt, { seaLevel, qualityCap: 1, projectedSpanPx });
// 脚本镜头可选：归一化 yaw/pitch ∈ [-1, 1]，然后恢复 idle。
god.setHeadPose(-0.35, 0.10);
god.resumeIdleHead();
// 场景退出时：
god.dispose();
```

- 宿主负责水面遮挡、海雾、光照、绘制预算、位置、路径与事件。控制器不接管 renderer，不自建循环，也不应该在同一网格上再运行动画 mixer。
- `setQuality('low'|'standard'|'high')` 返回承诺。成功为 `true`；失败、被较新的请求替代或被上限拦截为 `false`；无效值会拒绝。只并行持有一次未完成解析，失败保持上个良好模型。不要让画质切换阻塞帧更新。过期的解析即便完成也不会入场。支持手动切换；自动距离选择用实际渲染缓冲像素测量，不用 CSS 宽高。
- 每次 GLB 解析创建独立 scene 时维持默认 `owned`。已有共享缓存实例用 `resourceOwnership:'borrowed'`，宿主保留原 geometry、textures、bitmap 及其最后回收责任；控制器隔离可变 graph/material/morph。自有模型从场景移除时同时释放 GPU 对象和不再使用的已解码 ImageBitmap；借用模型的图片由调用方回收。
- 这些文件目前在 Studio，不会自动进入游戏或离线包。实施真正接入时，先确定场景资源所有权、正式素材地址和现有构建器可发现的导入路径；不要把 Studio URL 写成生产 CDN 或离线资源。
- 模型由项目提供，继承现有素材版本的授权；此补充不改变 GLB 内容或另行授权。

## 验收

在已有 b270e3a6 项目依赖（Three r187、Playwright Core、esbuild）下运行，不需引入其他 npm 包：

```sh
CHROMIUM_PATH=/path/to/chromium node verify.cjs /path/to/LonelySail
```

消费检查读实际项目 GLTF 解析模块与三个原始模型 SHA，开启本地 HTTP，用软件 Chromium WebGL2 实际绘制。验收的重点不是分辨率或性能：三份文件均加载、10,767 三角面与一个图元分别实际绘制、带符号的头部变形变化可见、换档共享头部参数/相位/灯强度/根节点不跳、延迟加载不复活旧请求、双实例不串色/动作、资源所有权和重复清理。`verification.json` 是从干净的固定提交稀疏检出、移动后的消费样例目录独立重跑的实测结果。原控制器会释放纹理对象，但在换档探针中没有显式关闭两个 ImageBitmap；此版本关闭两个，借用模式不会替宿主关闭。机器上使用现成 Chromium；未验证真机表现、游戏海况、WebGPU 游戏路径、上线与整包离线。
