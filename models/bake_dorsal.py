"""Bake a dorsal texture for the existing 3D viper from its overhead reference.

Needs the same NumPy, SciPy and Pillow environment as build_viper.py. The WebGL
mesh uses arc distance from the snout as u, and the projected diameter as v.
"""

import argparse
import json
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.interpolate import CubicHermiteSpline
from scipy.ndimage import map_coordinates

WIDTH = 3072
HEIGHT = 192


def arc_length(curve):
    return np.r_[0, np.cumsum(np.linalg.norm(np.diff(curve[:, :2], axis=0), axis=1))]


def projection(controls):
    # Chord-length Catmull-Rom. Radius follows the spine's timing, without
    # contributing to length at the broad cheeks or the thin tail.
    knots = arc_length(controls)
    step = np.diff(knots)[:, None]
    slope = np.diff(controls, axis=0) / step
    tangent = (slope[1:] * step[:-1] + slope[:-1] * step[1:]) / (step[1:] + step[:-1])
    spline = CubicHermiteSpline(knots, controls, np.vstack((slope[0], tangent, slope[-1])))

    # Uniform texel centers in arc length. Clamp the two tiny end caps to
    # interior samples so linear filtering never brings in the background.
    dense = np.linspace(0, knots[-1], WIDTH * 4 + 1)
    distance = arc_length(spline(dense))
    along = (np.arange(WIDTH) + 0.5) / WIDTH * distance[-1]
    t = np.interp(along.clip(2.0, distance[-1] - 2.0), distance, dense)
    x, y, radius = spline(t).T
    tangent = spline(t, 1)[:, :2]
    dx, dy = (tangent / np.linalg.norm(tangent, axis=1, keepdims=True)).T

    # Keep the rim about three source pixels inside the traced silhouette.
    # Compress only the perimeter so the key details retain their coordinates.
    across = (np.arange(HEIGHT)[:, None] + 0.5) * 2 / HEIGHT - 1
    margin = np.minimum(0.25 * radius, 3.2)
    offset = across * (radius - margin * abs(across) ** np.maximum(1, 0.18 * radius - 1))
    return y - dx * offset - 0.5, x + dy * offset - 0.5


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--reference", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    with Image.open(args.reference) as reference:
        if reference.size != (1405, 768):
            parser.error("The dorsal control points require the original 1405 × 768 image.")
        source = np.asarray(reference.convert("RGB"))

    controls = np.array(json.loads(Path(__file__).with_name("dorsal.json").read_text()))
    grid = projection(controls)
    atlas = np.stack([map_coordinates(source[:, :, i], grid, order=3) for i in range(3)], axis=-1)
    Image.fromarray(atlas).save(args.output, format="WEBP", quality=86, method=6)


if __name__ == "__main__":
    main()
