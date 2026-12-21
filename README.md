<h1 align="center">LonelySail · 孤帆</h1>

<p align="center">
  <strong>English</strong> &nbsp;·&nbsp; <a href="./README.zh-CN.md">简体中文</a> &nbsp;·&nbsp; <a href="./README.ja.md">日本語</a> &nbsp; <a href="https://github.com/sponsors/Ares-X"><img align="absmiddle" src="https://img.shields.io/badge/Sponsor-444c56?style=flat&amp;logo=githubsponsors&amp;logoColor=ff80b5" alt="Sponsor"></a>
</p>

<p align="center">A free, open-world 3D sailing game.<br>One boat, twelve seas, and a letter from Beacon Cape.</p>

<p align="center">
  <a href="https://lonelysail.app/"><strong>Play in your browser →</strong></a> &nbsp;·&nbsp;
  <a href="https://wiki.lonelysail.app/en/guide/">Sailing guide</a> &nbsp;·&nbsp;
  <a href="https://lonelysail.app/download/lonelysail.html">Offline HTML</a> &nbsp;·&nbsp;
  <a href="https://wiki.lonelysail.app/en/">Website</a>
</p>

<p align="center">
  <a href="https://lonelysail.app/">
    <picture>
      <source media="(prefers-reduced-motion: reduce)" srcset="./docs/media/sunset.webp">
      <img src="./docs/media/voyage.webp" width="100%" alt="A sailboat passes Moon Gate Arch at sunset, then climbs a wave in Storm Strait as lightning strikes">
    </picture>
  </a>
</p>

<p align="center">
  <strong>Download gameplay videos</strong> · MP4<br>
  <a href="./docs/media/LonelySail-Storm.mp4?raw=true">↓ Storm Strait · 20 s</a> &nbsp;·&nbsp;
  <a href="./docs/media/LonelySail-Voyage.mp4?raw=true">↓ Dawn to aurora · 24 s</a>
</p>

## Take the helm

Hold **W** to leave port. Steer with **A / D** and shorten sail with **S**. On a touchscreen, drag the tiller on the left and open the sail controls on the right.

For a first destination, open **Letter from Beacon Cape** on the title screen. Ruth has a crate of pilot lamps waiting on the barge. Follow the gold marker to the pier below the red-and-white lighthouse. Deliver the lamps in at least 60% condition and come back after dark to see two green lights on the pier.

## Choose a sea

Select a scene to start a practice voyage. For bigger swells, try the [gale in Storm Strait](https://lonelysail.app/?practice&scene=squall-passage&weather-practice=10&seed=9848). Watch for the orange wave marker, shorten sail and turn the bow into the waves.

<table>
  <tr>
    <td align="center" width="50%"><a href="https://lonelysail.app/?practice&amp;scene=04"><img src="./docs/media/downpour.webp" alt="Beacon Cape · Downpour"><br>Beacon Cape · Downpour</a></td>
    <td align="center" width="50%"><a href="https://lonelysail.app/?practice&amp;scene=squall-passage&amp;weather-practice=9&amp;seed=132"><img src="./docs/media/lightning.webp" alt="Storm Strait · Lightning"><br>Storm Strait · Lightning</a></td>
  </tr>
  <tr>
    <td align="center" width="50%"><a href="https://lonelysail.app/?practice&amp;scene=verdant-atoll"><img src="./docs/media/lagoon.webp" alt="Jadefloat Atoll · Shallows"><br>Jadefloat Atoll · Shallows</a></td>
    <td align="center" width="50%"><a href="https://lonelysail.app/?practice&amp;scene=polar-night"><img src="./docs/media/aurora.webp" alt="Twin Ridge Glacier · Aurora"><br>Twin Ridge Glacier · Aurora</a></td>
  </tr>
</table>

## Life between ports

- **Chart a course.** Press **G** to plot a route through twelve connected seas. Sail by hand or follow waypoints until you take the helm again.
- **Fish for supper.** Press **F** to rig a float, a lure or a bottom line. There are 128 species to record. Sell the catch in port or grill one over a fire on [Windswept Pine Island](https://lonelysail.app/?practice&scene=pine-camp).
- **Make a living.** Start with the Egret and 120 silver. Carry mail and freight, recover lost cargo and put the proceeds toward a new boat or better gear.

Some islands on the old charts can no longer be found. The sailors who come home with curious things in their holds seldom say where they found them.

<details>
<summary>Controls, offline play and save backups</summary>

| Action | Key |
| --- | --- |
| Sail forward / shorten sail | W / S |
| Steer left / right | A / D |
| Switch camera view | C |
| Open the nautical chart | G |
| Go fishing | F |
| Look through the spyglass or record a sighting | P |
| Hide the interface and enjoy the view | U |
| Open the handbook | H |

Download [lonelysail.html](https://lonelysail.app/download/lonelysail.html) and open it in a WebGL 2 browser. The game and its assets are in that one file. Saves stay in your browser. Use **Handbook → Save backups** to move a voyage between devices or editions.

If graphics keep cutting out, try [low-memory mode](https://lonelysail.app/?graphics=safe).

</details>

<details>
<summary>Earlier trailers and sailing clips</summary>

[Landscape trailer (23.5 s)](https://github.com/user-attachments/assets/05f35fdc-7ba2-427f-865a-b233de7eb930) · [Vertical trailer](https://github.com/user-attachments/assets/345afa6b-2a5b-463e-b525-d0b2d2f3295c)

[Glass Lagoon](https://github.com/user-attachments/assets/4f8d676e-9afe-4d75-8051-9498d1a1e3e1) · [Cape thunderstorm](https://github.com/user-attachments/assets/13e58762-3c6b-42bd-8bca-6bffed53cb7b) · [Moon Gate Arch at dusk](https://github.com/user-attachments/assets/bb41845e-173e-4866-b183-7e7f36ffb113) · [A whale breaches in the Capricorn Basin](https://github.com/user-attachments/assets/bb9ada3a-6ca4-4ba3-abab-5ee94aee50c3) · [Aurora over Twin Ridge Glacier](https://github.com/user-attachments/assets/a26b0150-5def-48d7-ab0f-61311efc3e4b) · [Cape downpour](https://github.com/user-attachments/assets/a743b974-3a74-4b84-9729-c2c637ad1e2a) · [Storm Strait](https://github.com/user-attachments/assets/5666b65e-12ca-4f73-8656-df2da3a42b53)

</details>

## Project

Built with JavaScript, Three.js, WebGPU and WebGL 2. [Architecture](./docs/architecture.md) · [Build, tests and credits](./docs/development.md) · [Player guide](./docs/player-guide.md) · [Issues](https://github.com/Ares-X/LonelySail/issues)

<details>
<summary>Device benchmark results</summary>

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

</details>
