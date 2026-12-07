"""Compare pixel-aligned renderer-study PNGs, using Python 3.9+, Pillow 9.1+ and NumPy.

python3 tools/renderer-study/quality.py output/study --temporal orbit-0,orbit-1,orbit-2
Inputs: ref-POSE.png and BACKEND-VARIANT-POSE.png. The caller supplies the final,
already-downsampled reference at the test resolution, or --prepare-refs downsamples
ref4x-POSE.png in linear display RGB. Scoring uses original-size 8-bit pixels.
"""

import argparse
import hashlib
import json
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, __version__ as pillow_version


BACKENDS = ("raw", "three-gl", "three-gpu", "three-fallback")
LABELS = {
    "ref": "Supersampled reference",
    "raw": "Raw WebGL2",
    "three-gl": "Three WebGLRenderer",
    "three-gpu": "TSL / WebGPU",
    "three-fallback": "TSL / WebGL2",
}
VARIANTS = ("analytic", "filtered", "anisotropic")
LUMA = np.array([0.2126, 0.7152, 0.0722], dtype=np.float64)
WEIGHTS = np.exp(-0.5 * (np.arange(-5, 6) / 1.5) ** 2)
WEIGHTS /= WEIGHTS.sum()


def csv_list(text):
    names = text.split(",")
    if not all(names) or len(names) != len(set(names)) or any(Path(name).name != name for name in names):
        raise argparse.ArgumentTypeError("Use comma-separated, unique pose names without paths")
    return names


def load_rgb(path, size=None):
    with Image.open(path) as source:
        if source.mode not in ("RGB", "RGBA", "L", "LA", "P"):
            raise ValueError(f"Expected 8-bit display image, got {source.mode}: {path}")
        if source.mode.endswith("A") or "transparency" in source.info:
            if source.convert("RGBA").getchannel("A").getextrema() != (255, 255):
                raise ValueError(f"Transparent pixels have no defined display color: {path}")
        if size is not None and size != source.size:
            raise ValueError(f"Image size {source.size} differs from reference {size}: {path}")
        return source.convert("RGB")


def downsample_reference(source, destination, scale):
    # This integrates already quantized display values. It cannot recover HDR
    # radiance clipped or tone-mapped before the high-resolution PNG was saved.
    image = load_rgb(source)
    if image.width % scale or image.height % scale:
        raise ValueError(f"Reference size {image.size} must be divisible by scale {scale}: {source}")
    pixels = np.asarray(image)
    width, height = image.width // scale, image.height // scale
    codes = np.arange(256, dtype=np.float64) / 255
    decode = np.where(codes <= 0.04045, codes / 12.92, ((codes + 0.055) / 1.055) ** 2.4)
    output = np.empty((height, width, 3), dtype=np.uint8)
    for channel in range(3):
        blocks = decode[pixels[:, :, channel]].reshape(height, scale, width, scale)
        mean = blocks.mean(axis=(1, 3), dtype=np.float64)
        encoded = np.where(mean <= 0.0031308, 12.92 * mean, 1.055 * mean ** (1 / 2.4) - 0.055)
        output[:, :, channel] = np.floor(np.clip(encoded, 0, 1) * 255 + 0.5).astype(np.uint8)
    Image.fromarray(output).save(destination)
    return {
        "source": source.name,
        "sha256": hashlib.sha256(source.read_bytes()).hexdigest(),
        "source_size": list(image.size),
        "scale": scale,
    }


def regions(height, horizon):
    # 0-based half-open rows; the zone boundaries round down in pixel space.
    return {
        "full": (0, height),
        "horizon": tuple(int(y * height) for y in horizon),
        "ocean": (int(0.65 * height), height),
    }


def gaussian_valid(values):
    """Separable 11x11 Gaussian on native pixels, excluding incomplete windows."""
    width = values.shape[1] - 10
    height = values.shape[0] - 10
    rows = sum(w * values[:, i : i + width] for i, w in enumerate(WEIGHTS))
    return sum(w * rows[i : i + height, :] for i, w in enumerate(WEIGHTS))


def ssim_map(reference, candidate, ref_mean, ref_variance):
    if ref_mean is None:
        return None
    mean = gaussian_valid(candidate)
    variance = np.maximum(0, gaussian_valid(candidate**2) - mean**2)
    covariance = gaussian_valid(reference * candidate) - ref_mean * mean
    c1, c2 = (0.01 * 255) ** 2, (0.03 * 255) ** 2
    return (
        (2 * mean * ref_mean + c1)
        * (2 * covariance + c2)
        / ((mean**2 + ref_mean**2 + c1) * (variance + ref_variance + c2))
    )


def psnr(sse, count):
    return "inf" if sse == 0 else 10 * math.log10(255**2 * count / sse)


def measure(delta, score_map, ranges):
    y = delta @ LUMA
    result = {}
    for name, (lo, hi) in ranges.items():
        if lo >= hi:
            raise ValueError(f"Empty {name} region at this resolution")
        rgb = delta[lo:hi]
        luma = y[lo:hi]
        # A valid-window map starts with the source's top-left 11-pixel window.
        scores = score_map[lo : max(lo, hi - 10)] if score_map is not None else None
        windows = scores.size if scores is not None else 0
        result[name] = {
            "pixels": luma.size,
            "rgb_abs": float(np.abs(rgb).sum()),
            "y_abs": float(np.abs(luma).sum()),
            "rgb_sse": float(np.square(rgb).sum()),
            "y_sse": float(np.square(luma).sum()),
            "windows": windows,
            "ssim_sum": float(scores.sum()) if windows else 0,
            "ssim_p05": float(np.percentile(scores, 5)) if windows else None,
        }
    return result


def summarize(items):
    def total(key):
        return sum(row[key] for row in items)

    pixels, windows = total("pixels"), total("windows")
    result = {"poses": len(items), "pixels": pixels, "ssim_windows": windows}
    if not pixels:
        return result
    p05s = [r["ssim_p05"] for r in items if r["ssim_p05"] is not None]
    result.update(
        rgb_mae=total("rgb_abs") / (3 * pixels),
        luma_mae=total("y_abs") / pixels,
        rgb_psnr_db=psnr(total("rgb_sse"), 3 * pixels),
        luma_psnr_db=psnr(total("y_sse"), pixels),
        luma_ssim=total("ssim_sum") / windows if windows else None,
        worst_pose_luma_ssim_p05=min(p05s) if p05s else None,
    )
    return result


def contact_sheet(label, views, variants, output, crop=None):
    ref = views["ref"]
    if crop:
        x, y, w, h = crop
        rect = (x, y, x + w, y + h)
        if x < 0 or y < 0 or w < 1 or h < 1 or rect[2] > ref.width or rect[3] > ref.height:
            raise ValueError(f"Crop {rect} exceeds {label} canvas {ref.size}")
        size = (w, h)
    else:
        w = min(256, ref.width)
        size = (w, max(1, round(ref.height * w / ref.width)))
    w, h = size
    col_width = max(210, w) + 6
    sheet = Image.new(
        "RGB", ((1 + len(BACKENDS)) * col_width + 6, 22 + len(variants) * (h + 26)), (23, 25, 29)
    )
    draw = ImageDraw.Draw(sheet)
    draw.text((6, 3), label, fill="white")
    for row, variant in enumerate(variants):
        for col, backend in enumerate(("ref",) + BACKENDS):
            key = "ref" if backend == "ref" else f"{backend}-{variant}"
            image = views.get(key)
            x, y = 6 + col * col_width, 22 + row * (h + 26)
            title = LABELS[backend] if backend == "ref" else f"{LABELS[backend]} / {variant}"
            draw.text((x, y), title if image else title + " [missing]", fill="white")
            if image is not None:
                tile = image.crop(rect) if crop else image.resize(size, Image.Resampling.LANCZOS)
                sheet.paste(tile, (x, y + 17))
    sheet.save(output)


def temporal_errors(images, trajectories, horizon, configs):
    pairs = []
    for poses in trajectories:
        for before, after in zip(poses, poses[1:]):
            if before not in images or after not in images:
                raise ValueError(f"Temporal pair {before},{after} must have references in --poses")
            ref_a = load_rgb(images[before]["ref"])
            ref_b = load_rgb(images[after]["ref"], ref_a.size)
            expected = np.asarray(ref_b, dtype=np.int16) - np.asarray(ref_a, dtype=np.int16)
            pairscores = {}
            for config in configs:
                if config not in images[before] or config not in images[after]:
                    continue
                a = load_rgb(images[before][config], ref_a.size)
                b = load_rgb(images[after][config], ref_a.size)
                delta = np.asarray(b, dtype=np.int16) - np.asarray(a, dtype=np.int16) - expected
                y = delta @ LUMA
                pairscores[config] = {
                    zone: {
                        "pixels": (hi - lo) * ref_a.width,
                        "rgb_delta_mae": float(np.abs(delta[lo:hi]).mean()),
                        "luma_delta_mae": float(np.abs(y[lo:hi]).mean()),
                    }
                    for zone, (lo, hi) in regions(ref_a.height, horizon).items()
                }
            pairs.append({"from": before, "to": after, "scores": pairscores})
    pooled = {}
    for config in configs:
        pooled[config] = {}
        for zone in ("full", "horizon", "ocean"):
            scored = [pair["scores"][config][zone] for pair in pairs if config in pair["scores"]]
            pixels = sum(row["pixels"] for row in scored)
            stats = {"pairs": len(scored), "pixels": pixels}
            if pixels:
                for metric in ("rgb_delta_mae", "luma_delta_mae"):
                    stats[metric] = sum(row[metric] * row["pixels"] for row in scored) / pixels
            pooled[config][zone] = stats
    return pairs, pooled


def markdown(report):
    horizon_lo, horizon_hi = report["metrics"]["horizon_normalized_y"]
    rows = [
        "# Renderer image comparison",
        "",
        "Errors use displayed 8-bit RGB and Rec.709 luma. PSNR is in dB. "
        "The SSIM column averages valid Gaussian windows inside each region. "
        "Every candidate is compared with the supplied reference for its own pose.",
        f"The horizon band covers {horizon_lo:.1%} to {horizon_hi:.1%} of image height from the top. "
        "The ocean region covers the bottom 35% of the image.",
        "",
    ]
    if report["missing"]:
        rows.extend(
            [
                f"Partial set. {len(report['missing'])} candidate image(s) missing. "
                "Use the JSON to identify matched poses before comparing configurations.",
                "",
            ]
        )
    for zone in ("full", "horizon", "ocean"):
        rows.extend(
            [
                f"## {zone.capitalize()}",
                "",
                "| Configuration | Poses | RGB MAE | Luma MAE | RGB PSNR | Luma PSNR | Luma SSIM |",
                "| --- | ---: | ---: | ---: | ---: | ---: | ---: |",
            ]
        )
        for config, regions_by_name in report["pooled"].items():
            data = regions_by_name[zone]
            if not data["poses"]:
                continue
            fields = [data[k] for k in ("rgb_mae", "luma_mae", "rgb_psnr_db", "luma_psnr_db", "luma_ssim")]
            formatted = [
                f"{v:.4f}" if isinstance(v, float) else ("n/a" if v is None else v) for v in fields
            ]
            rows.append("| " + " | ".join([config, str(data["poses"]), *formatted]) + " |")
        rows.append("")
    if report["temporal_pairs"]:
        rows.extend(
            [
                "## Changes between consecutive poses",
                "",
                "Mean absolute error of the signed luma change relative to the same reference pair. "
                "Zero means the measured frame-to-frame change equals the reference change.",
                "",
                "| Configuration | Pairs | Full | Horizon | Ocean |",
                "| --- | ---: | ---: | ---: | ---: |",
            ]
        )
        for config, zones in report["temporal_pooled"].items():
            if zones["full"]["pairs"]:
                values = [f'{zones[zone]["luma_delta_mae"]:.4f}' for zone in ("full", "horizon", "ocean")]
                rows.append("| " + " | ".join([config, str(zones["full"]["pairs"]), *values]) + " |")
        rows.append("")
    for pose, files in report["sheets"].items():
        links = [f"[{key}]({filename})" for key, filename in files.items()]
        rows.append(f"{pose}  " + " · ".join(links) + "  ")
    rows.extend(
        ["", "Per-pose measurements and SHA-256 source hashes are in [quality.json](quality.json)."]
    )
    return "\n".join(rows) + "\n"


def main():
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    parser.add_argument("run", type=Path)
    parser.add_argument("--output", type=Path, help="default: RUN/quality")
    parser.add_argument(
        "--prepare-refs",
        action="store_true",
        help="make ref-POSE.png from ref4x-POSE.png by averaging exact blocks in linear sRGB",
    )
    parser.add_argument("--scale", type=int, default=4, help="reference samples per axis (default: 4)")
    parser.add_argument("--poses", type=csv_list, help="default: all ref-*.png")
    parser.add_argument(
        "--variants",
        type=csv_list,
        default=VARIANTS,
        help="select comma-separated variants (default: analytic,filtered,anisotropic)",
    )
    parser.add_argument(
        "--temporal",
        action="append",
        type=csv_list,
        default=[],
        help="ordered neighbouring poses in one trajectory; repeat for other trajectories",
    )
    parser.add_argument(
        "--horizon",
        type=float,
        nargs=2,
        default=(0.40, 0.60),
        metavar=("LOW", "HIGH"),
        help="normalized y band around the horizon (default: 0.40 0.60)",
    )
    parser.add_argument(
        "--crop", type=int, nargs=4, metavar=("X", "Y", "W", "H"), help="also output 1:1 crop sheets"
    )
    parser.add_argument("--no-sheets", action="store_true")
    parser.add_argument(
        "--require-complete",
        action="store_true",
        help="require each selected variant for all four backends at each pose",
    )
    args = parser.parse_args()
    unknown = set(args.variants).difference(VARIANTS)
    if unknown:
        parser.error(f"Unknown variant(s): {sorted(unknown)}")
    configs = [f"{backend}-{variant}" for backend in BACKENDS for variant in args.variants]
    if not 0 <= args.horizon[0] < args.horizon[1] <= 1:
        parser.error("--horizon needs 0 <= LOW < HIGH <= 1")
    if any(len(trajectory) < 2 for trajectory in args.temporal):
        parser.error("--temporal needs at least two neighbouring poses")
    if args.scale < 2:
        parser.error("--scale must be an integer of at least two")
    available = {p.stem[4:] for p in args.run.glob("ref-*.png")}
    if args.prepare_refs:
        available.update(p.stem[6:] for p in args.run.glob("ref4x-*.png"))
    poses = args.poses or sorted(available)
    if not poses:
        parser.error("no reference PNGs found")
    output = args.output or args.run / "quality"
    output.mkdir(parents=True, exist_ok=True)
    images, missing, sheets = {}, [], {}
    totals = {cfg: {zone: [] for zone in ("full", "horizon", "ocean")} for cfg in configs}
    pose_scores = {}
    for pose in poses:
        ref_path = args.run / f"ref-{pose}.png"
        large = args.run / f"ref4x-{pose}.png"
        prepared = (
            downsample_reference(large, ref_path, args.scale)
            if args.prepare_refs and large.is_file()
            else None
        )
        if not ref_path.is_file():
            parser.error(f"Missing reference: {ref_path}")
        ref = load_rgb(ref_path)
        reference = np.asarray(ref, dtype=np.float64)
        ref_y = reference @ LUMA
        mean = gaussian_valid(ref_y) if min(ref.size) >= 11 else None
        variance = np.maximum(0, gaussian_valid(ref_y**2) - mean**2) if mean is not None else None
        ranges = regions(ref.height, args.horizon)
        views = {"ref": ref}
        files = images[pose] = {"ref": ref_path}
        scores = {}
        for cfg in configs:
            path = args.run / f"{cfg}-{pose}.png"
            if not path.is_file():
                missing.append(path.name)
                continue
            files[cfg] = path
            candidate = load_rgb(path, ref.size)
            if not args.no_sheets:
                views[cfg] = candidate
            rgb = np.asarray(candidate, dtype=np.float64)
            ssim = ssim_map(ref_y, rgb @ LUMA, mean, variance)
            per_region = measure(rgb - reference, ssim, ranges)
            scores[cfg] = {zone: summarize([stats]) for zone, stats in per_region.items()}
            for zone, stats in per_region.items():
                totals[cfg][zone].append(stats)
        hashes = {path.name: hashlib.sha256(path.read_bytes()).hexdigest() for path in files.values()}
        pose_scores[pose] = {
            "size": list(ref.size),
            "row_ranges": ranges,
            "prepared_reference": prepared,
            "sha256": hashes,
            "scores": scores,
        }
        if not args.no_sheets:
            sheets[pose] = {"overview": f"{pose}-overview.png"}
            contact_sheet(pose, views, args.variants, output / sheets[pose]["overview"])
            if args.crop:
                sheets[pose]["crop"] = f"{pose}-crop.png"
                contact_sheet(
                    pose + "  1:1", views, args.variants, output / sheets[pose]["crop"], args.crop
                )
    if not any(groups["full"] for groups in totals.values()):
        parser.error("no matching candidate PNGs")
    pairs, temporal_pooled = temporal_errors(images, args.temporal, args.horizon, configs)
    report = {
        "environment": {
            "python": sys.version.split()[0],
            "numpy": np.__version__,
            "pillow": pillow_version,
        },
        "metrics": {
            "domain": "encoded display RGB, 0..255, no resampling or color transform",
            "reference_preparation": "Inverse sRGB of 8-bit supplied samples, integer box average in display-linear RGB, sRGB encode, round to 8 bits; no reconstruction of pre-tone-map HDR",
            "luma_weights": LUMA.tolist(),
            "range": 255,
            "ssim": "11x11 Gaussian sigma=1.5, population moments, K1=.01, K2=.03; window wholly inside region",
            "pooling": "Pixel-weighted errors; PSNR from pooled squared error; SSIM by valid window count",
            "temporal": "MAE of signed adjacent-frame changes minus the corresponding reference change",
            "horizon_normalized_y": args.horizon,
            "ocean_normalized_y": [0.65, 1],
        },
        "variants": args.variants,
        "crop_xywh": args.crop,
        "sheets": sheets,
        "missing": missing,
        "poses": pose_scores,
        "pooled": {
            cfg: {zone: summarize(items) for zone, items in groups.items()}
            for cfg, groups in totals.items()
        },
        "temporal_pairs": pairs,
        "temporal_pooled": temporal_pooled,
    }
    (output / "quality.json").write_text(
        json.dumps(report, indent=2, allow_nan=False) + "\n", encoding="utf-8"
    )
    (output / "quality.md").write_text(markdown(report), encoding="utf-8")
    print(f"{len(poses)} pose(s), {len(missing)} missing candidate(s); results: {output}")
    return 1 if missing and args.require_complete else 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (ValueError, OSError) as error:
        sys.exit(str(error))
