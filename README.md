# LonelySail · 孤帆 — Open-World 3D Sailing Game

**English** · [简体中文](./README.zh-CN.md) · [日本語](./README.ja.md)

**LonelySail (孤帆) is a free 3D sailing game you can play in your browser.** Leave familiar shores behind, sail between storms and starlight, discover lost ruins, or find a moment of peace on a quiet island.

[**Play LonelySail in your browser**](https://lonelysail.app/) · [Game overview](https://wiki.lonelysail.app/en/) · [Offline HTML edition](https://lonelysail.app/download/lonelysail.html) · [Sailing guide](https://wiki.lonelysail.app/en/guide/)

[![A wooden sailboat with red and white sails crosses the sea at sunset in LonelySail](https://assets.lonelysail.app/media/c761e01d42766fbbd436.webp)](https://lonelysail.app/)

> One sailor, one sailboat, and a seemingly endless sea.

On charts drawn long ago are islands that no longer exist.

Some say they sank beneath the waves; others insist they were never there. Now and then, sailors return from distant voyages with strange objects, but rarely speak of what they have seen.

And now it is your turn to sail.

## Gameplay trailer and sailing clips

https://github.com/user-attachments/assets/05f35fdc-7ba2-427f-865a-b233de7eb930

[Landscape trailer (23.5 s)](https://github.com/user-attachments/assets/05f35fdc-7ba2-427f-865a-b233de7eb930) · [Vertical trailer](https://github.com/user-attachments/assets/345afa6b-2a5b-463e-b525-d0b2d2f3295c)

| [Glass Lagoon](https://github.com/user-attachments/assets/4f8d676e-9afe-4d75-8051-9498d1a1e3e1) | [Cape thunderstorm](https://github.com/user-attachments/assets/13e58762-3c6b-42bd-8bca-6bffed53cb7b) |
| --- | --- |
| ![A sailboat and its shadow glide over a shallow sandbank](./docs/media/glass-lagoon.gif) | ![Lightning illuminates a sailboat and breaking waves](./docs/media/lightning-at-sea.gif) |

[Moon Gate Arch at dusk](https://github.com/user-attachments/assets/bb41845e-173e-4866-b183-7e7f36ffb113) · [A whale breaches in the Southern Basin](https://github.com/user-attachments/assets/bb9ada3a-6ca4-4ba3-abab-5ee94aee50c3) · [Aurora over Twin Ridge Glacier](https://github.com/user-attachments/assets/a26b0150-5def-48d7-ab0f-61311efc3e4b) · [Cape downpour](https://github.com/user-attachments/assets/a743b974-3a74-4b84-9729-c2c637ad1e2a) · [Storm Strait](https://github.com/user-attachments/assets/5666b65e-12ca-4f73-8656-df2da3a42b53)

## Sailing, fishing, and life at sea

- **Sail at your own pace** — Take the helm, raise your sails, trim the sheets, and feel how wind and swell shape your journey. Or follow a charted route and watch the coastline slip away.
- **Chase the changing light** — Experience dawn, sunsets, moonlit waters, thick fog, and thunderstorms. Watch the ocean reflect the changing sky, with bioluminescent waters and the northern lights on night voyages.
- **Explore eight connected seas** — Discover tropical atolls, glaciers, volcanic islands, and offshore storms across a world spanning 76.8 km east to west and 38.4 km north to south.
- **Go fishing** — Try float fishing, lure fishing, and bottom fishing. Learn to cast, play, and land your catch as you discover 125 fish species and fill your fish almanac.
- **Make a life on the water** — Deliver mail and cargo, trade goods, grill fish, and recover lost objects. Earn silver, purchase and outfit new vessels, and discover the people and stories of coastal ports.
- **Remember your voyage** — Sail different vessels, observe whales and seabirds through a spyglass, and record what you see in your journal. Follow mysterious rumors into the fog to discover unusual ruins.

## The eight seas

| Sea region | What awaits |
| --- | --- |
| Cloudmirror Sea (云镜海) | Clouds reflected on calm waters |
| Homeward Basin (回帆海盆) | Ocean swells and golden sunsets |
| Startide Sea (星潮海) | Deep blue nights and glowing waters |
| Long Isles Channel (长屿水道) | Turquoise currents and leaping flying fish |
| Southern Basin (南回海盆) | Jellyfish, whales, and warm ocean eddies |
| Storm Strait (风暴海峡) | Sheets of rain, strong winds, and towering waves |
| Emerald Atoll (浮翠环礁) | Tropical islands, mangroves, and clear shallows |
| Northern Crown Sea (北冕外海) | Drifting ice, glaciers, and auroras |

[Camp on Windswept Pine Island (风剪松岛)](https://lonelysail.app/?scene=pine-camp) · [Visit the glass lagoon (白沙浅湾)](https://lonelysail.app/?scene=glass-lagoon) · [Sail into the northern channel of the Crescent Isles (弦月列岛北槽)](https://lonelysail.app/?scene=ink-sea)

## How to play

### Play online

Open [lonelysail.app](https://lonelysail.app/) and select **启航** (Set sail). No installation is required. Keyboard and touch controls are supported.

The following controls will help you navigate the current Chinese-language game interface. The Chinese names of the sea regions above also correspond to the in-game chart.

| Action | Key |
| --- | --- |
| Raise sails / lower sails | W / S |
| Steer left / right | A / D |
| Switch camera view | C |
| Open the nautical chart | G |
| Go fishing | F |
| Look through the spyglass or record a sighting | P |
| Hide the interface and enjoy the view | U |
| Open the sailing guide | H |

On a touchscreen, drag the helm in the lower-left corner and open the sail controls (帆装) in the lower-right corner to raise or lower your sails.

You start aboard the Egret (白鹭) with 120 silver. The chart marks four levels of danger. When an orange wave warning appears, shorten sail and turn the bow toward the crest. A breaking wave on the beam can sweep cargo or crew overboard or capsize the boat. You can swim back aboard. After a shipwreck, you lose that vessel and its cargo and start again at your last port.

If you encounter repeated graphics interruptions or limited video memory, try the [low-memory mode](https://lonelysail.app/?graphics=safe).

### Play offline

Download [lonelysail.html](https://lonelysail.app/download/lonelysail.html) and open it in a browser that supports WebGL 2. The file contains the game and its assets. Progress is saved in your browser. To move a voyage between devices or editions, export and import the save using the in-game sailing guide (**航海手册**).

For more sailing tips, routes, harbor stories, and save migration instructions, see the [complete sailing guide (中文)](./docs/player-guide.md).

<!-- lab-benchmarks:start -->
## Real-device benchmark

Measured with the LAN test lab (`npm run lab`): practice scenes, seed 9848, automatic render quality, 20 s after a 3 s warm-up. Frame time is the interval between presented frames. Build `07299486, befc9160` (WebGL2 fallback candidate, PR #606), measured 2026-12-11.

| Device | Hardware | Browser | Scene | Backend | Render size | Frame time p50 / p95 / p99 | FPS | Result |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| mac | MacBook Pro, Apple M3 Max, 64 GB unified | Chrome 158 | calm | webgpu | 1920×1080 @2x | 8.3 / 9.3 / 16.7 ms | 117.6 | pass |
| mac | MacBook Pro, Apple M3 Max, 64 GB unified | Chrome 158 | calm | webgl2 | 1920×1080 @2x | 8.4 / 17.5 / 25.1 ms | 83.6 | pass |
| mac | MacBook Pro, Apple M3 Max, 64 GB unified | Chrome 158 | storm | webgpu | 1920×1080 @2x | 8.3 / 16.7 / 17.3 ms | 106.8 | pass |
| mac | MacBook Pro, Apple M3 Max, 64 GB unified | Chrome 158 | storm | webgl2 | 1920×1080 @2x | 9.4 / 25.1 / 31.5 ms | 69.8 | pass |
| iphone | iPhone 13 Pro Max, Apple A15 Bionic, 6 GB | Safari iOS 18.6.2 | calm | webgpu | 570×993 @3x | 26.0 / 34.0 / 78.0 ms | 37.0 | pass |
| iphone | iPhone 13 Pro Max, Apple A15 Bionic, 6 GB | Safari iOS 18.6.2 | calm | webgl2 | 570×993 @3x | 51.0 / 56.0 / 63.0 ms | 19.5 | pass |
| iphone | iPhone 13 Pro Max, Apple A15 Bionic, 6 GB | Safari iOS 18.6.2 | storm | webgpu | 570×993 @3x | 34.0 / 79.0 / 104.0 ms | 27.0 | pass |
| iphone | iPhone 13 Pro Max, Apple A15 Bionic, 6 GB | Safari iOS 18.6.2 | storm | webgl2 | 570×993 @3x | 58.0 / 67.0 / 75.0 ms | 17.0 | pass |
| razer | Razer Blade 16, NVIDIA GeForce RTX 5080 Laptop GPU, 16 GB VRAM | Chrome 158 | calm | webgpu | 1933×1072 @2x | 7.0 / 7.1 / 13.9 ms | 139.8 | pass |
| razer | Razer Blade 16, NVIDIA GeForce RTX 5080 Laptop GPU, 16 GB VRAM | Chrome 158 | calm | webgl2 | 1933×1072 @2x | 7.0 / 7.1 / 7.4 ms | 143.0 | pass |
| razer | Razer Blade 16, NVIDIA GeForce RTX 5080 Laptop GPU, 16 GB VRAM | Chrome 158 | storm | webgpu | 1933×1072 @2x | 7.0 / 7.6 / 14.0 ms | 135.9 | pass |
| razer-igpu | Razer Blade 16, Intel(R) Graphics (integrated) | Edge 159 | calm | webgpu | 1284×717 @2x | 55.7 / 83.4 / 104.2 ms | 19.0 | pass |
| razer-igpu | Razer Blade 16, integrated GPU | Edge 159 | calm | webgl2 | — | — | — | fail |
| razer-igpu | Razer Blade 16, integrated GPU | Edge 159 | storm | webgl2 | — | — | — | fail |
<!-- lab-benchmarks:end -->

## About the project

LonelySail is meant to be a little world at sea that you can return to whenever you like — somewhere for both the adventure of a storm and the quiet pleasure of an ordinary voyage.

If you encounter a problem or have an idea for something you would love to do at sea, share it in [Issues](https://github.com/Ares-X/LonelySail/issues).

LonelySail uses JavaScript, WebGL 2, and Three.js. [Source and architecture (中文)](./docs/architecture.md) · [Local builds, tests, and asset credits (中文)](./docs/development.md)

---

May every voyage bring you something new to discover.
