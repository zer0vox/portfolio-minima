"""Bake the fixed-camera viper exit. Run from the portfolio root with
py models/bake_motion.py --output src/assets/viper-motion.bin
"""

import argparse
import json
import os
from pathlib import Path

# Small vector batches are quicker without a BLAS thread pool.
os.environ["OPENBLAS_NUM_THREADS"] = "1"
import numpy as np
from build_viper import norm, spine, ss
from scipy.interpolate import CubicSpline
from scipy.ndimage import gaussian_filter1d
from scipy.optimize import minimize
from scipy.spatial import cKDTree
from scipy.spatial.transform import Rotation

rings = np.arange(289) * 0.5
base, side, up = spine(rings)
P = base[:, :3] - [0, 0, 65]
frames = 65


def distance(points):
    return np.r_[0.0, np.cumsum(np.linalg.norm(np.diff(points, axis=0), axis=1))]


length = distance(P)


def track(points):
    # Subdivide before measuring so that long and short spans travel at
    # the same speed. The input runs from the foreground into the coil.
    q = np.asarray(points)
    knots = distance(q)
    fine = CubicSpline(knots, q, bc_type="natural")(np.linspace(0, knots[-1], 1800))
    s = distance(fine)
    return CubicSpline(s, fine), s[-1]


def release(points):
    # Anchor the pointed tail. The leading end runs past the bottom of
    # the lettering and continues out of shot along the exit tangent.
    f, total = track(points)
    s = total - length[-1] + length
    return f(np.maximum(s, 0)) + np.minimum(s, 0)[:, None] * f(0, 1)


def guides():
    # Corresponding landmarks along the track, from the letter mask through
    # the high loop on the right to the low loop on the left and the tail.
    yield from json.loads(Path(__file__).with_name("exit.json").read_text())
    yield (
        1.0,
        np.column_stack((np.linspace(-55, 71, 25), np.linspace(-681, -405, 25), np.linspace(985, 710, 25))),
    )


def poses():
    path, _ = track(
        np.vstack(
            (
                P[::-1],
                [79, -33, 601],
                [48, -125, 648],
                [-16, -217, 696],
                [-69, -315, 742],
                [-70, -455, 813],
                [10, -656, 920],
                [22, -900, 1048],
            )
        )
    )
    s = distance(P[::-1])[-1]
    times, poses = zip(*guides())
    # Interpolate the bends, then re-sample by length. Interpolating the
    # body vertices themselves would shorten the inside of each curve.
    interp = CubicSpline(times, poses, bc_type="natural")
    Q = []
    for t in np.linspace(0, 1, frames):
        if t <= 0.51:
            d = 2420 * (t - 0.096 * (1 - np.exp(-t / 0.096)))
            q = path(s + d - length)
            pivot = 14
            rot = Rotation.from_euler(
                "xyz",
                [
                    0.35 * ss(0, 360, d),
                    -0.28 * ss(0, 220, d) + 0.37 * ss(280, 590, d),
                    -0.06 * ss(0, 320, d),
                ],
            ).as_matrix()
            head = (P - P[pivot]) @ rot.T + q[pivot]
            q = q + (head - q) * (1 - ss(215, 464, length))[:, None]
        if t >= times[0]:
            new = release(interp(t))
            q = new if t >= 0.51 else q + (new - q) * ss(times[0], 0.51, t)
        Q.append(q)
    Q[0] = P
    return np.array(Q)


def relax(q):
    # Reduce acceleration, enforce nearly constant arc length, and separate
    # neighboring coils in 3D. Use a coarser grid for the offline solve.
    samples = 126
    axis = np.linspace(0, length[-1], samples)
    delta = axis[1]
    target = CubicSpline(length, q, axis=1)(axis)
    radius = np.interp(axis, length, base[:, 3:5].mean(axis=1))
    widths = np.tile(radius, frames)
    frame_index = np.repeat(np.arange(frames) * 310, samples)
    weights = np.ones_like(target)
    weights[:26, :6] = 100.0
    weights[:, :, -1] *= 0.55

    def gradient(data):
        x = data.reshape(target.shape)
        p = x - target
        grad = p * weights
        energy = np.sum(grad * p)
        for ax, w in ((0, 18.0), (1, 15.0)):
            dd = w * np.diff(x, 2, axis=ax)
            energy += np.sum(dd**2) / w
            rows = grad if ax == 0 else grad.swapaxes(0, 1)
            a = dd if ax == 0 else dd.swapaxes(0, 1)
            rows[2:] += a
            rows[1:-1] -= 2 * a
            rows[:-2] += a
        # Never let an inner bend fold back through the previous ring.
        bend = np.diff(x, n=2, axis=1)
        curvature = np.linalg.norm(bend, axis=2, keepdims=True)
        surplus = np.maximum(0.0, curvature - 0.73 * delta**2 / radius[None, 1:-1, None])
        force = 520.0 * surplus * bend / np.maximum(curvature, 1e-6)
        grad[:, 2:] += force
        grad[:, 1:-1] -= 2 * force
        grad[:, :-2] += force
        energy += 520.0 * np.sum(surplus**2)
        v = np.diff(x, axis=1)
        d = np.linalg.norm(v, axis=-1, keepdims=True)
        ext = d - delta
        spring = 1100.0
        force = spring * v * (ext / np.maximum(1.0e-6, d))
        energy += spring * np.sum(ext**2)
        grad[:, 1:] += force
        grad[:, :-1] -= force
        points = x.reshape(-1, 3)
        indices = np.flatnonzero(points[:, 1] > -505)
        tree = cKDTree(np.column_stack([points[indices], frame_index[indices]]))
        i, j = indices[tree.query_pairs(262, output_type="ndarray")].T
        r = (widths[i] + widths[j]) * 1.04
        free = (j - i) * delta > 1.47 * r
        i, j, r = i[free], j[free], r[free]
        vec = points[i] - points[j]
        d = np.linalg.norm(vec, axis=-1)
        overlap = np.minimum(0.0, d - r)
        push = 145.0 * (overlap / np.maximum(1.0e-6, d))[:, None] * vec
        energy += 145.0 * np.sum(overlap**2)
        np.add.at(grad.reshape(-1, 3), i, push)
        np.add.at(grad.reshape(-1, 3), j, -push)
        return energy * 0.5, grad.ravel()

    result = minimize(
        gradient,
        target.ravel(),
        method="L-BFGS-B",
        jac=True,
        options={"maxiter": 335, "ftol": 1e-7, "maxcor": 6},
    )
    fitted = CubicSpline(axis, result.x.reshape(target.shape), axis=1)(length)
    mask = ss(0, 0.16, np.linspace(0, 1, frames))[:, None] * ss(232, 443, length)[None, :]
    # Only the first few rings use the rigid skull during the visible dip.
    mask = np.maximum(mask, ss(0.42, 0.55, np.linspace(0, 1, frames))[:, None])
    result = q + (fitted - q) * mask[:, :, None]
    lengths = np.linalg.norm(np.diff(result, axis=1), axis=2).sum(axis=1)
    if np.max(abs(lengths / length[-1] - 1)) > 0.02:
        raise ValueError("Spine length changes by more than 2%")
    return result


def rig(q):
    # Move each cross-section of the original sculpt by a rigid transform.
    # A common skull joint keeps both horns, eyes and cheeks registered.
    tangent = norm(gaussian_filter1d(norm(np.gradient(q, axis=1)), 2, axis=1))
    tangent[0] = np.cross(up, side)
    # Parallel transport avoids the singularity of a fixed up vector
    # when the high coil turns straight down.
    right = np.empty_like(tangent)
    right[0] = side
    for i in range(1, frames):
        pre, post = tangent[i - 1], tangent[i]
        axis = np.cross(pre, post)
        first = np.cross(axis, right[i - 1])
        right[i] = norm(
            right[i - 1]
            + first
            + np.cross(axis, first) / np.maximum(0.001, 1.0 + (pre * post).sum(1, keepdims=True))
        )
    above = norm(np.cross(right, tangent))
    # Redistribute torsion over the surrounding length rather than
    # letting a few rings accumulate all the twist as the loop opens.
    change = np.arctan2((above[:, :-1] * right[:, 1:]).sum(-1), (right[:, :-1] * right[:, 1:]).sum(-1))
    twist = np.cumsum(np.pad(change, ((0, 0), (1, 0))), axis=1)
    offset = gaussian_filter1d(twist, 23.0, axis=1) - twist
    adjust = (offset - offset[0]) * ss(255, 540, length)[None, :]
    right = np.cos(adjust[:, :, None]) * right + np.sin(adjust[:, :, None]) * above
    above = norm(np.cross(right, tangent))
    initial = np.stack((side, up, np.cross(side, up)), axis=2)
    current = np.stack((right, above, -tangent), axis=3)
    matrices = current @ initial.swapaxes(-1, -2)
    # Lock the upper skull to the transform fitted to its rest landmarks.
    u, _, vh = np.linalg.svd((q[:, :21] - q[:, 14:15]).transpose(0, 2, 1) @ (P[:21] - P[14]))
    u[:, :, -1] *= np.sign(np.linalg.det(u @ vh))[:, None]
    stiff = u @ vh
    angles = Rotation.from_matrix(stiff).as_rotvec()
    rotations = Rotation.from_matrix(matrices.reshape(-1, 3, 3)).as_rotvec().reshape(q.shape)
    rotations[:, :42] += (angles[:, None, :] - rotations[:, :42]) * (
        1 - ss(215, 620, length[:42])[None, :, None]
    )
    quats = Rotation.from_rotvec(rotations.reshape(-1, 3)).as_quat().reshape(frames, -1, 4)
    for i in range(1, frames):
        flip = np.sum(quats[i - 1] * quats[i], axis=1) < 0
        quats[i, flip] *= -1
    # Track shadows from the nearer bends as the rear loop pays out.
    occlusion = np.zeros((frames, len(P)))
    radii = base[:, 3:5].mean(axis=1)
    apart = np.abs(length[:, None] - length[None, :]) > 270.0
    for i, p in enumerate(q):
        gap = p[:, None] - p[None, :]
        cover = ss(65.0, 175.0, -gap[:, :, 2]) * apart
        r = np.linalg.norm(gap[:, :, :2], axis=2) - radii[None, :]
        occlusion[i] = np.max((1.0 - ss(0.0, radii[:, None] * 1.72, r)) * cover, axis=1)
    occlusion = gaussian_filter1d(occlusion, 2, axis=1)
    centers = np.dstack((q, occlusion))
    result = np.concatenate([centers, quats]).astype("<f2")
    assert result.shape == (130, 289, 4) and np.isfinite(result).all()
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    rig(relax(poses())).tofile(args.output)
