"""Bake registered frontal portraits onto the playable head's exported Blender UVs.

Run from the project root after running sculpt_heads.py. face_landmarks.json
stores measured source-image pixel coordinates, so rebuilding the maps only
requires Pillow, NumPy and SciPy.
"""
import json
import math
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import map_coordinates

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / 'public/assets'
FACES = ASSETS / 'faces'
W, H = 1024, 512
u, down = np.meshgrid((np.arange(W) + 0.5) / W, (np.arange(H) + 0.5) / H)
angle = (u - .5) * 2 * math.pi
side = np.abs(angle)


def smooth(x, low, high):
    t = np.clip((x - low) / (high - low), 0, 1)
    return t * t * (3 - 2 * t)


def blend(a, b, weight):
    return a + (b - a) * weight[..., None]


def sample(portrait, x, y):
    x, y = np.broadcast_arrays(x, y)
    return np.stack([
        map_coordinates(portrait[:, :, channel], [y, x], order=1, mode='nearest')
        for channel in range(3)
    ], axis=-1)


def surface():
    js = (ASSETS / 'head-blender.js').read_text().strip()
    head = json.loads(js.removeprefix('export default ').removesuffix(';'))
    uv = np.array(head['uv']).reshape(-1, 2)
    columns = np.sum(uv[:, 0] == 0)
    xyz = np.array(head['position']).reshape(columns, -1, 3)
    uv = uv.reshape(*xyz.shape[:2], 2)
    # The neck shares V=0 with the lowest jaw ring. Only the jaw ring is
    # projected here; the face material extends the side-skin colour below it.
    begin = np.flatnonzero(uv[:, 0, 1] > 0)[0] - 1
    xyz = xyz[begin:]
    nx, ny = xyz.shape[1] - 1, xyz.shape[0] - 1
    grid = [(1 - down) * ny, u * nx]
    return tuple(map_coordinates(xyz[:, :, i], grid, order=1, mode='nearest') for i in (0, 1))


def expression_displacement(x, y, p):
    """Small brow and lip shifts on one identity preserve registration at rest."""
    lx, ly, rx, ry, _, _, ml, myl, mr, myr = p['features']
    span = rx - lx
    dx, dy = np.zeros_like(x), np.zeros_like(y)
    for sign, ex, ey in [(-1, lx, ly), (1, rx, ry)]:
        brow = np.exp(-((x - (ex - sign * .07 * span)) / (.22 * span)) ** 2
                      - ((y - (ey - .25 * span)) / (.09 * span)) ** 2)
        dx += sign * span * .012 * brow
        dy -= span * .019 * brow
    my = (myl + myr) / 2
    for mx in (ml, mr):
        lip = np.exp(-((x - mx) / (.14 * span)) ** 2 - ((y - my) / (.12 * span)) ** 2)
        dy -= .012 * span * lip
    return dx, dy


def bake(name, p, world_x, world_y):
    portrait = np.asarray(Image.open(FACES / f'{name}.jpg').convert('RGB'), dtype=np.float32)
    lx, ly, rx, ry, nose_x, nose_y, ml, myl, mr, myr = p['features']
    span = rx - lx
    eye_x, eye_y = (lx + rx) / 2, (ly + ry) / 2
    lip_x, lip_y = (ml + mr) / 2, (myl + myr) / 2
    crown, chin = p['crown'], p['chin']
    face_y = np.interp(world_y, [-.122, -.063, -.024, .012, .136],
                       [chin, lip_y, nose_y, eye_y, crown])
    center = np.interp(world_y, [-.122, -.063, -.024, .012, .136],
                       [lip_x, lip_x, nose_x, eye_x, eye_x])
    face_x = center + world_x * span / .064
    face_y += world_x * (ry - ly) / .064

    # Use skin outward from the mouth and below the eyes. Bounded patches
    # keep eyebrows, ears and the studio background off the side of the head.
    sign = np.where(angle < 0, -1, 1)
    cheek_x = eye_x + sign * span * (.74 + .055 * np.sin(2 * angle + down * 5))
    cheek_y = eye_y + span * (.46 + .095 * np.cos(3 * angle - down * 8))
    skin = sample(portrait, cheek_x, cheek_y)
    # Sample outside the centre part. Repeating a patch that crosses the
    # scalp part would paint several bright partings around the back of the head.
    hair_x = eye_x + span * (.49 + .17 * np.sin(1.6 * angle + down * 3))
    hair_y = crown + (eye_y - crown) * (.21 + .035 * np.cos(3 * angle - down * 3))
    hair = sample(portrait, hair_x, hair_y)
    hairline = (.21 + .19 * smooth(side, .67, 1.22) + .12 * smooth(side, 1.2, 1.45)
                + .30 * smooth(side, 1.75, 2.20))
    base = blend(hair, skin, smooth(down, hairline - .012, hairline + .021))

    for i, direction in enumerate((-1, 1)):
        ex, ey, ear_w, ear_h = p['ears'][i]
        ear_u = (angle * direction - 1.63) / .27
        ear_v = (down - .602) / .112
        ear = sample(portrait, ex + direction * ear_w * ear_u, ey + ear_h * ear_v)
        base = blend(base, ear, 1 - smooth(np.hypot(ear_u, ear_v), .61, 1))

    # All facial landmarks are projected onto their matching sculpt positions.
    # Fade before the source pinna is reached. The ear above then appears once.
    taper = smooth(down, .76, 1)
    weight = 1 - smooth(side, .73 - .23 * taper, 1.23 - .36 * taper)
    for suffix in ('', '-expression'):
        x, y = face_x, face_y
        if suffix:
            dx, dy = expression_displacement(x, y, p)
            x, y = x + dx, y + dy
        front = sample(portrait, x, y)
        # A turned jaw reveals the studio background outside the silhouette
        # in the orthographic photograph. Feather those grey pixels back to skin.
        skin_chroma = front[..., 0] - front[..., 2]
        outside_jaw = smooth(side, .5, .85) * smooth(down, .66, .85)
        matte = 1 - outside_jaw * (1 - smooth(skin_chroma, 6, 24))
        atlas = blend(base, front, weight * matte)
        Image.fromarray(atlas.clip(0, 255).astype(np.uint8)).save(
            FACES / f'{name}{suffix}-wrap.jpg', quality=94, subsampling=0)


if __name__ == '__main__':
    positions = surface()
    landmarks = json.loads((ROOT / 'model/face_landmarks.json').read_text())
    for identity, points in landmarks.items():
        bake(identity, points, *positions)
