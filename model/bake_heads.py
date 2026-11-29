"""Bake registered frontal portraits onto the playable head's exported Blender UVs.

Run from the project root after running sculpt_heads.py. face_landmarks.json
stores measured source-image pixel coordinates, so rebuilding the maps only
requires Pillow, NumPy and SciPy.
"""
import base64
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


def surface(name):
    js = (ASSETS / 'head-blender.js').read_text().strip()
    head = json.loads(js.removeprefix('export default ').removesuffix(';'))
    deltas_js = (ASSETS / 'head-blends.js').read_text().strip()
    deltas = json.loads(deltas_js.removeprefix('export default ').removesuffix(';'))
    xz = np.frombuffer(base64.b64decode(deltas[name]), dtype='<i2').reshape(-1, 2) / 100000.
    uv = np.array(head['uv']).reshape(-1, 2)
    columns = np.sum(uv[:, 0] == 0)
    positions = np.array(head['position']).reshape(-1, 3)
    positions[:, [0, 2]] += xz
    xyz = positions.reshape(columns, -1, 3)
    uv = uv.reshape(*xyz.shape[:2], 2)
    # The neck shares V=0 with the lowest jaw ring. Only the jaw ring is
    # projected here; the face material extends the side-skin colour below it.
    begin = np.flatnonzero(uv[:, 0, 1] > 0)[0] - 1
    xyz = xyz[begin:]
    nx, ny = xyz.shape[1] - 1, xyz.shape[0] - 1
    grid = [(1 - down) * ny, u * nx]
    return tuple(map_coordinates(xyz[:, :, i], grid, order=1, mode='nearest') for i in (0, 1, 2))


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


# Registered eye height, crown height and horizontal nose/ear positions
# measured on a common 399 x 266 inspection viewport for each contact sheet.
VIEWS = {
    'passer':   [(8,  92, 100,28), (393,308,100,27)],
    'resident': [(10, 87, 105,34), (392,309,103,35)],
    'lin':      [(6,  80, 107,39), (390,310,103,40)],
    'amina':    [(9,  87, 105,34), (390,311,103,34)],
    'ravi':     [(10, 88, 118,36), (391,310,116,35)],
    'clara':    [(6,  78, 105,32), (391,312,105,34)],
}

def profile_reprojection(name, points, world_y, world_z, atlas):
    img = np.asarray(Image.open(ROOT/'model/reference/multiview'/f'{name}.jpg').convert('RGB'), dtype=np.float32)
    sy, sx = img.shape[:2]
    eye = float(np.mean(points[[33,133,362,263],1]))
    nose_z = float(points[4,2])
    flattened = np.zeros_like(atlas); support = np.zeros_like(world_y)
    for index,(nose,ear,eye_px,crown) in enumerate(VIEWS[name]):
        px = (ear + (world_z-.006)*(nose-ear)/(nose_z-.006))*sx/399
        py = (eye_px+(world_y-eye)*(crown-eye_px)/(.131-eye))*sy/266
        rgba = sample(img, px, py)
        high,low = np.max(rgba,axis=-1),np.min(rgba,axis=-1)
        mean = np.mean(rgba,axis=-1)
        mask = np.maximum(smooth(high-low,5,15),1-smooth(mean,53,94))
        # Protect pose overlaps and grey silhouette fringes. Keep the original
        # nape transition at collar height and retain the registered front.
        mask *= smooth(world_y,-.176,-.144)
        mask *= smooth(px,5,19)*(1-smooth(px,sx-19,sx-5))
        mask *= smooth(py,6,25)*(1-smooth(py,sy-55,sy-27))
        mask *= (angle < 0) if index == 0 else (angle >= 0)
        weight = mask*smooth(side,.79,1.38)*(1-smooth(side,2.12,2.63))
        # Subtle warm undertone to match the original studio light.
        rgba=np.clip(rgba*np.array([1.026,1.004,.988]),0,255)
        flattened += rgba*weight[...,None];support+=weight
    return atlas*(1-support[...,None]) + flattened

def bake(name, p, fitted, world_x, world_y, world_z):
    portrait = np.asarray(Image.open(FACES / f'{name}.jpg').convert('RGB'), dtype=np.float32)
    # The native triangulated face uses the original ImageGen camera UVs.
    # Generate its expression in that same source texture space so eyes and
    # lips retain their registered positions as the material blends.
    image_y, image_x = np.indices(portrait.shape[:2], dtype=np.float32)
    dx, dy = expression_displacement(image_x, image_y, p)
    expressive_front = sample(portrait, image_x + dx, image_y + dy)
    Image.fromarray(expressive_front.clip(0, 255).astype(np.uint8)).save(
        FACES / f'{name}-front-expression.jpg', quality=97, subsampling=0)
    lx, ly, rx, ry, nose_x, nose_y, ml, myl, mr, myr = p['features']
    span = rx - lx
    eye_x, eye_y = (lx + rx) / 2, (ly + ry) / 2
    crown, chin = p['crown'], p['chin']
    # Invert the measured model-to-image projection at all 468 facial landmarks.
    # Each actor gets its own surface and calibration. Iris vertices are excluded
    # because the ray-cast surface ends at the lids.
    points = np.asarray(fitted['xyz'])[:468]
    image_uv = np.asarray(fitted['uv_image'])[:468] * portrait.shape[1::-1]
    projected = np.column_stack([points[:, 0], points[:, 1], np.ones(len(points))])
    projection, *_ = np.linalg.lstsq(projected, image_uv, rcond=None)
    face_x = world_x * projection[0, 0] + world_y * projection[1, 0] + projection[2, 0]
    face_y = world_x * projection[0, 1] + world_y * projection[1, 1] + projection[2, 1]
    # The landmark mesh terminates at the hairline and chin. Continue the
    # registered projection into the cap and underside, keeping studio
    # backdrop/garment pixels off the cranial poles.
    top_y = .123
    crown_source_y = top_y * projection[1, 1] + projection[2, 1]
    face_y += (crown - crown_source_y) * smooth(world_y, .063, top_y)
    chin_y = points[152, 1]
    face_y = np.minimum(face_y, chin - 1 + 4 * smooth(chin_y - world_y, .002, .014))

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
        atlas = profile_reprojection(name, points, world_y, world_z, atlas)
        # Padded neck seam for the turned jaw. A single coherent lower-neck
        # sample avoids squeezing the portrait's cropped jaw/hair/fringe pixels
        # along every vertex beyond the original front capture.
        neck = sample(portrait, eye_x + sign*span*(.16+.12*np.cos(angle)),
                      chin + span*(.20+.050*np.sin(angle)))
        colour = neck*np.array([.91,.89,.88])
        atlas = blend(atlas, colour, .82*smooth(down,.84,.98))
        Image.fromarray(atlas.clip(0, 255).astype(np.uint8)).save(
            FACES / f'{name}{suffix}-wrap.jpg', quality=94, subsampling=0)


if __name__ == '__main__':
    fit = json.loads((ROOT / 'model/fitted_portraits.json').read_text())
    landmarks = json.loads((ROOT / 'model/face_landmarks.json').read_text())
    for identity, points in landmarks.items():
        bake(identity, points, fit[identity], *surface(identity))
