# SPDX-License-Identifier: AGPL-3.0-or-later
# The pictures of a fan world (tools/fanworld.mjs; ruling 188 (4)). Two jobs:
#   relief <raw> <out>   from the heights the import worked out (raw/relief.u8, four points a cell, with raw/land.u8, cover.u8,
#                        ice.u8 and meta.json), the relief as Capo's map reads it: grey with 96 the sea's surface, ice in the
#                        alpha channel (255 none, 128 ice), as maps/relief.webp. Fine detail is added at the full size, rough
#                        where the land is high and gentle where it is low, and the sea falls away from the coast. Writes
#                        relief-high-west.webp and relief-high-east.webp (the large relief in halves, as the Earth's),
#                        relief.webp (half its size) and cover.webp (16 times the class in red, lossless, as maps/cover.webp).
#   segment <image> <hints.json> <raw> <cells across>
#                        a painted region map read into cells: the sea found by its colour, each region by flat colour, the
#                        borders, names and hatching drawn over it given to the region they lie on. Writes raw/segments.i32
#                        (a region a cell, -1 the sea), raw/rough.u8 (how much of each cell was hatched, 0 to 255),
#                        raw/segments.json ({ W, H, crop, regions: [{ colour, cells, tags }] }) and raw/segments.png to look at.
# python -I tools/fanworld.py relief <raw> <out>   (Needs NumPy, SciPy and Pillow.)
import json, pathlib, site, sys
sys.path.append(site.getusersitepackages())
import numpy as np
from PIL import Image
from scipy import ndimage

SEA = 96
QUALITY = 80


def noise(rng, h, w, period):
    """Smooth noise from -1 to 1 with features about period points apart: random values on a coarse grid, eased up."""
    gh, gw = max(2, h // period + 2), max(2, w // period + 2)
    g = rng.uniform(-1, 1, (gh, gw)).astype(np.float32)
    return np.asarray(Image.fromarray(g, mode="F").resize((w, h), Image.BICUBIC), dtype=np.float32)


def relief(raw, out):
    raw, out = pathlib.Path(raw), pathlib.Path(out)
    meta = json.loads((raw / "meta.json").read_text())
    W, H, K = meta["W"], meta["H"], meta["K"]
    w, h = W * K, H * K
    rng = np.random.default_rng(sum(ord(c) * (i + 1) for i, c in enumerate(meta["seed"])) % (2 ** 32))
    base = np.fromfile(raw / "relief.u8", dtype=np.uint8).reshape(h, w).astype(np.float32)
    up = lambda name: np.asarray(Image.fromarray(np.fromfile(raw / name, dtype=np.uint8).reshape(H, W) * 255).resize((w, h), Image.BILINEAR), dtype=np.float32) / 255
    land = ndimage.gaussian_filter(up("land.u8"), K * 0.6) > 0.5  # the coast eased off the cells' corners
    ice = ndimage.gaussian_filter(up("ice.u8"), K) > 0.5
    # fine detail: octaves of noise, stronger where the land stands high; ridged noise on the heights
    fbm = sum(noise(rng, h, w, p) * (p / 128) ** 0.55 for p in (256, 128, 64, 32, 16, 8, 4, 2))
    # ridges: the sharp crests of folded noise at three sizes, each half the last, so ranges branch into spurs
    ridge = sum((1 - np.abs(noise(rng, h, w, p))) ** 3 * k for p, k in ((96, 1.0), (40, 0.55), (16, 0.3), (6, 0.15)))
    lift = np.clip((base - 100) / 60, 0.2, 1.0)
    hills = np.clip((base - 125) / 55, 0, 1) ** 1.3
    v = base + fbm * 22 * lift + ridge * 48 * hills - 10 * hills
    v = np.where(land, np.clip(v, SEA + 1, 255), 0)
    # the sea: a shelf off every coast, then deep water, with a little swell on the floor
    far = ndimage.distance_transform_edt(~land)
    deep = SEA - 1 - 78 * np.clip(far / (40 * K), 0, 1) ** 0.6 + noise(rng, h, w, 64) * 5
    v = np.where(land, v, np.clip(deep, 16, SEA - 1))
    v = ndimage.gaussian_filter(v, 0.7)
    v = np.where(land, np.maximum(v, SEA + 1), np.minimum(v, SEA - 1))
    grey = np.clip(np.rint(v), 0, 255).astype(np.uint8)
    alpha = np.where(ice & land, 128, 255).astype(np.uint8)
    rgba = np.dstack([grey, grey, grey, alpha])
    out.mkdir(parents=True, exist_ok=True)
    half = w // 2
    Image.fromarray(rgba[:, :half]).save(out / "relief-high-west.webp", quality=QUALITY, method=6)
    Image.fromarray(rgba[:, half:]).save(out / "relief-high-east.webp", quality=QUALITY, method=6)
    Image.fromarray(rgba).resize((w // 2, h // 2), Image.LANCZOS).save(out / "relief.webp", quality=QUALITY, method=6)
    cover = np.fromfile(raw / "cover.u8", dtype=np.uint8).reshape(H, W) * 16
    Image.fromarray(np.dstack([cover, cover, cover])).resize((W * 2, H * 2), Image.NEAREST).save(out / "cover.webp", lossless=True, method=6)
    land_v = grey[land]
    print(json.dumps({"relief": [w, h], "land": [int(land_v.min()), int(land_v.max())], "sea": [int(grey[~land].min()), int(grey[~land].max())]}))


def segment(image, hints, raw, cells):
    """A painted map to cells. Sea: blue that is far bluer than it is red. Regions: pixels of one flat colour joined, the dark
    lines and lettering between them given to the region they lie in, hatching of a darker shade of a region's colour joined
    to it, and specks too small to be a land given to their neighbours."""
    hints = json.loads(pathlib.Path(hints).read_text(encoding="utf8"))
    im = Image.open(image).convert("RGB")
    x0, y0, x1, y1 = hints.get("crop") or [0, 0, im.width, im.height]
    k = hints.get("scale", 1)  # a small picture is enlarged first, so thin coasts and small isles survive the reading
    c = im.crop((x0, y0, x1, y1))
    a = np.asarray(c.resize((c.width * k, c.height * k), Image.LANCZOS) if k > 1 else c, dtype=np.int32)
    a = np.dstack([ndimage.median_filter(a[..., c], 3) for c in range(3)])
    h, w = a.shape[:2]
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    if hints.get("sea_rgb"):  # the sea's own colours, where it is not plain blue
        d = np.min([np.abs(a - np.array(c)).sum(axis=2) for c in hints["sea_rgb"]], axis=0)
        sea = d < hints.get("sea_tol", 40)
    else:
        sea = (b > 140) & (b - r > 70) & (b - g > 25) & (r < 110)
    for mx0, my0, mx1, my1 in hints.get("mask", []):
        sea[max(0, my0 - y0) * k:max(0, my1 - y0) * k, max(0, mx0 - x0) * k:max(0, mx1 - x0) * k] = True
    sea = ndimage.binary_opening(sea, iterations=1)
    # small bits of "sea" closed in by land are lakes or lettering: lettering is filled, lakes over 400 points kept
    sl, sn = ndimage.label(sea)
    sizes = ndimage.sum(np.ones_like(sl), sl, range(1, sn + 1))
    edge = set(np.unique(np.concatenate([sl[0], sl[-1], sl[:, 0], sl[:, -1]]))) - {0}
    keep_sea = np.zeros(sn + 1, bool)
    for k in range(1, sn + 1):
        keep_sea[k] = k in edge or sizes[k - 1] > hints.get("lake", 400)
    sea = keep_sea[sl]
    # specks of "land" in open water (the sea's lettering, wave marks, dots) go under; islands keep
    ll, ln = ndimage.label(~sea)
    lsize = ndimage.sum(np.ones_like(ll), ll, range(1, ln + 1))
    grey = (a.max(axis=2) - a.min(axis=2)) < 45  # white or black: lettering, not a land's colour
    gfrac = ndimage.mean(grey, ll, range(1, ln + 1))
    drop = (lsize < hints.get("islet", 60)) | ((lsize < hints.get("lettering", 3000)) & (gfrac > 0.45))
    sea = sea | np.isin(ll, np.flatnonzero(drop) + 1)
    if hints.get("islands"):
        # a painted terrain map, not a colour a region: each island is a region, and a large land is cut into pieces of
        # about the given size (points of the enlarged picture), by seeds spread far apart over it
        from scipy.spatial import cKDTree
        lab, m = ndimage.label(~sea)
        target, nxt = hints["islands"], m + 1
        out_lab = lab.copy()
        for comp in range(1, m + 1):
            ys, xs = np.nonzero(lab == comp)
            want = int(round(len(xs) / target))
            if want < 2:
                continue
            pts = np.column_stack([xs, ys])[:: max(1, len(xs) // 4000)]
            seeds = [pts[0]]
            dist = np.hypot(*(pts - pts[0]).T)
            for _ in range(want - 1):
                q = pts[int(dist.argmax())]; seeds.append(q); dist = np.minimum(dist, np.hypot(*(pts - q).T))
            _, near = cKDTree(np.array(seeds)).query(np.column_stack([xs, ys]))
            out_lab[ys, xs] = np.where(near == 0, comp, nxt + near - 1)
            nxt += want - 1
        lab, n = out_lab, nxt
        hatched = np.zeros((h, w), bool)
        mean = np.zeros((n + 1, 3))
        for c in range(3):
            mean[:, c] = ndimage.mean(a[..., c], lab, range(n + 1))
    else:
        lum = a.sum(axis=2) / 3
        dark = (lum < hints.get("dark", 70)) & ~sea  # border lines and lettering's outlines
        # flat colours: each pixel's colour rounded, then joined where neighbours are close
        q = (a // 20).astype(np.int32)
        key = (q[..., 0] * 64 + q[..., 1]) * 64 + q[..., 2]
        key = np.where(sea | dark, -1, key)
        labels = np.zeros((h, w), np.int32)
        n = 0
        for k in np.unique(key):
            if k < 0:
                continue
            l, m = ndimage.label(key == k)
            labels[l > 0] = l[l > 0] + n
            n += m
        # pieces smaller than a land: given to the neighbour they share most border with, again and again
        mean = np.zeros((n + 1, 3))
        for c in range(3):
            mean[:, c] = ndimage.mean(a[..., c], labels, range(n + 1))
        size = np.bincount(labels.ravel(), minlength=n + 1).astype(np.int64)
        small = hints.get("small", 160)
        hatch = np.zeros(n + 1)
        joined_shade = np.zeros(n + 1, bool)
        parent = np.arange(n + 1)

        def root(i):
            while parent[i] != i:
                parent[i] = parent[parent[i]]
                i = parent[i]
            return i
        for _round in range(6):
            lab = np.array([root(i) for i in range(n + 1)], np.int32)[labels]
            us, vs = [], []
            for A, B in ((lab[:, :-1], lab[:, 1:]), (lab[:-1, :], lab[1:, :])):
                m = (A != B) & (A > 0) & (B > 0)
                us += [A[m], B[m]]; vs += [B[m], A[m]]
            us, vs = np.concatenate(us).astype(np.int64), np.concatenate(vs).astype(np.int64)
            pk, pc = np.unique(us * (n + 1) + vs, return_counts=True)
            total = np.bincount(us, minlength=n + 1)
            best = {}
            for k, c in zip(pk.tolist(), pc.tolist()):
                u, v = divmod(k, n + 1)
                if c > best.get(u, (0, 0))[0]:
                    best[u] = (c, v)
            changed = 0
            for u in sorted(best, key=lambda u: size[u]):
                ru = root(u)
                if ru != u:
                    continue
                c, v = best[u]
                rv = root(v)
                if rv == ru:
                    continue
                border = total[u]
                cu, cv = mean[u], mean[rv]
                # a darker shade of the same colour, mostly inside one neighbour: hatching on that land
                chroma = np.abs(cu / max(1, cu.sum()) - cv / max(1, cv.sum())).sum()
                shade = chroma < 0.09 and cu.sum() < cv.sum() and c > 0.6 * border
                if size[u] < small or shade:
                    parent[u] = rv
                    size[rv] += size[u]
                    if shade:
                        hatch[rv] += size[u]
                        joined_shade[u] = True
                    changed += 1
            if not changed:
                break
        lab = np.array([root(i) for i in range(n + 1)], np.int32)[labels]
        # dark lines and lettering, and whatever was left unjoined, go to the nearest land
        holes = (lab == 0) & ~sea
        idx = ndimage.distance_transform_edt(holes | sea, return_distances=False, return_indices=True)
        filled = lab[idx[0], idx[1]]
        lab = np.where(sea, 0, np.where(holes, filled, lab))
    if not hints.get("islands"):  # the hatching: pixels joined to a land as a darker shade of it
        hatched = np.isin(labels, np.flatnonzero(joined_shade)) & ~sea
    # to cells: the most common label in each cell's square, the sea where it holds half
    H = round(cells * h / w)
    ys = (np.arange(H) + 0.5) * h / H
    xs = (np.arange(cells) + 0.5) * w / cells
    small_lab = lab[ys.astype(int)[:, None], xs.astype(int)[None, :]]
    sea_frac = ndimage.zoom(sea.astype(np.float32), (H / h, cells / w), order=1)[:H, :cells]
    small_lab = np.where(sea_frac > 0.5, 0, small_lab)
    rough = ndimage.zoom(ndimage.gaussian_filter(hatched.astype(np.float32), 3), (H / h, cells / w), order=1)[:H, :cells]
    # what is left too small to read at this size (glyphs of the sea's names, islets) goes under
    cnt = np.bincount(small_lab.ravel())
    small_lab = np.where(cnt[small_lab] < hints.get("least", 8), 0, small_lab)
    ids = sorted(set(np.unique(small_lab)) - {0})
    remap = {u: i for i, u in enumerate(ids)}
    out = np.full(small_lab.shape, -1, np.int32)
    for u, i in remap.items():
        out[small_lab == u] = i
    raw = pathlib.Path(raw)
    raw.mkdir(parents=True, exist_ok=True)
    out.astype("<i4").tofile(raw / "segments.i32")
    np.clip(rough * 255 * 2, 0, 255).astype(np.uint8).tofile(raw / "rough.u8")
    regions = [{"colour": "#%02x%02x%02x" % tuple(int(c) for c in mean[u]), "cells": int((out == i).sum()), "tags": []} for u, i in remap.items()]
    (raw / "segments.json").write_text(json.dumps({"W": cells, "H": H, "crop": [x0, y0, x1, y1], "regions": regions}))
    # a picture to check the reading by: each region a colour, its number at its middle
    rng = np.random.default_rng(7)
    pal = np.vstack([[30, 60, 110], rng.integers(60, 255, (len(ids), 3))]).astype(np.uint8)
    pic = Image.fromarray(pal[out + 1]).resize((cells * 2, H * 2), Image.NEAREST)
    from PIL import ImageDraw
    d = ImageDraw.Draw(pic)
    for i in range(len(ids)):
        yy, xx = np.nonzero(out == i)
        if len(xx):
            d.text((int(xx.mean() * 2) - 6, int(yy.mean() * 2) - 5), str(i), fill=(0, 0, 0))
    pic.save(raw / "segments.png")
    print(json.dumps({"regions": len(ids), "cells": [cells, H]}))


if __name__ == "__main__":
    if sys.argv[1:2] == ["relief"]:
        relief(*sys.argv[2:4])
    elif sys.argv[1:2] == ["segment"]:
        segment(sys.argv[2], sys.argv[3], sys.argv[4], int(sys.argv[5]))
    else:
        sys.exit(__doc__ or "python -I tools/fanworld.py relief <raw> <out> | segment <image> <hints.json> <raw> <cells>")
