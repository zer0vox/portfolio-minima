"""Offline builder for the portfolio's horned viper.

Requires Python, numpy, scipy, Pillow, moderngl, and an OpenGL 3.3 context.
Supply the original 1376 x 752 reference PNG to rebuild the sculpture and atlas.
Use --model with the exported GLB to render a preview without the source image.
The optional --turntable output also needs FFmpeg with libx264 on PATH.
"""

import argparse
import io
import json
import math
import struct
import subprocess
from pathlib import Path

import moderngl as gl
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

# Control cage, in the reference camera's coordinates (Y down, Z toward viewer).
# The head follows a flatter profile with broader cheek bones than the neck.
W, H = 1376, 752
cage = np.array(
    [
        # rib x y z hRadius vRadius
        [0, 763, 351, 793, 1, 1],
        [1, 762, 350, 788, 23, 20],
        [2, 762, 347, 779, 43, 36],
        [3, 760, 342, 765, 64, 48],
        [4, 760, 333, 747, 84, 61],
        [5, 757, 323, 727, 102, 68],
        [6, 754, 313, 705, 119, 75],
        [7, 749, 303, 683, 132, 78],
        [8, 742, 296, 655, 148, 82],
        [9, 736, 283, 622, 152, 83],
        [10, 732, 271, 586, 145, 83],
        [11, 729, 262, 552, 125, 81],
        [12, 723, 256, 526, 102, 74],
        [13, 715, 250, 501, 87, 66],
        [14, 704, 244, 476, 81, 64],
        [16, 660, 233, 397, 78, 69],
        [19, 586, 219, 308, 87, 82],
        [23, 570, 194, 162, 76, 79],
        [27, 604, 171, -19, 77, 74],
        [31, 709, 159, -151, 75, 69],
        [33, 785, 166, -193, 75, 70],
        [36, 903, 192, -216, 71, 69],
        [41, 1090, 207, -167, 72, 70],
        [44, 1175, 225, -79, 75, 76],
        [47, 1192, 264, 28, 81, 92],
        [49, 1176, 288, 85, 92, 86],
        [51, 1129, 302, 129, 95, 80],
        [55, 977, 282, 142, 91, 79],
        [58, 880, 271, 165, 91, 84],
        [61, 805, 300, 232, 95, 94],
        [64, 774, 364, 313, 96, 95],
        [68, 703, 444, 413, 105, 94],
        [73, 558, 515, 494, 116, 105],
        [78, 375, 538, 485, 119, 113],
        [82, 243, 506, 425, 115, 114],
        [86, 217, 427, 296, 109, 106],
        [90, 257, 369, 153, 106, 102],
        [94, 359, 340, 64, 106, 102],
        [96, 406, 339, 32, 99, 100],
        [98, 459, 347, 8, 90, 100],
        [103, 560, 456, 28, 89, 85],
        [108, 740, 542, 130, 78, 75],
        [112, 848, 590, 152, 65, 61],
        [116, 966, 560, 98, 61, 60],
        [120, 1014, 478, -15, 60, 64],
        [124, 950, 436, -151, 68, 74],
        [127, 864, 435, -180, 67, 76],
        [129, 805, 445, -197, 60, 57],
        [134, 643, 455, -237, 42, 39],
        [139, 517, 381, -269, 28, 26],
        [144, 390, 328, -292, 1, 1],
    ],
    float,
)
cage[:, 1] -= 688
cage[:, 2] = 376 - cage[:, 2]
cage[:, 3] -= 200


def norm(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1.0e-10)


def ss(a, b, x):
    f = np.clip((x - a) / (b - a), 0, 1)
    return f * f * (3 - 2 * f)


def spline(pts, t):
    xs = pts[:, 0]
    vs = pts[:, 1:]
    i = np.clip(np.searchsorted(xs, t, side="right") - 1, 0, len(pts) - 2)
    span = (xs[i + 1] - xs[i])[..., None]
    f = (t - xs[i])[..., None] / span
    a = np.maximum(i - 1, 0)
    b = np.minimum(i + 2, len(pts) - 1)
    s0 = (vs[i + 1] - vs[a]) * (span / (xs[i + 1] - xs[a])[..., None])
    s1 = (vs[b] - vs[i]) * (span / (xs[b] - xs[i])[..., None])
    return vs[i] + (vs[i + 1] - vs[i]) * ss(0, 1, f) + f * (1 - f) * ((1 - f) * s0 - f * s1)


def spine(t):
    C = spline(cage, t)
    span = np.minimum(
        0.82 + ss(7.0, 21.0, t) * 3.15, np.minimum(np.maximum(1.3, t), np.maximum(1.0, 144 - t))
    )
    forward = norm((spline(cage, np.minimum(144, t + span)) - spline(cage, np.maximum(0, t - span)))[:, :3])
    # Horizontal cheek axis, with the dorsal ridge kept upright.
    side = norm(np.cross(forward, [0, 1, 0]))
    up = norm(np.cross(side, forward))
    return C, side, up


def shell(t, a):
    B, S, D = spine(t)
    c = np.cos(a)[None, :]
    v = np.sin(a)[None, :]
    t = t[:, None]
    face = 1.0 - ss(8, 14, t)
    jaw = 0.034 * np.exp(-(((v + 0.34) * 16) ** 2)) * face
    brow = 0.13 * np.exp(-(((v - 0.57) * 5) ** 2) - ((t - 4.85) * 0.65) ** 2)
    px = c + face * (np.sign(c) * np.abs(c) ** 0.74 - c)
    py = v + face * (np.sign(v) * np.abs(v) ** 0.86 - v)
    loft = px * (1.0 - jaw + brow) * B[:, 3:4]
    high = py * B[:, 4:5]
    P = B[:, None, :3] + loft[:, :, None] * S[:, None, :] + high[:, :, None] * D[:, None, :]
    # Paired orbital depressions, raised brows and the fine jawline.
    x = P[:, :, 0] + 688
    y = 376 - P[:, :, 1]
    fx = 1.0 - ss(7, 10, t)
    lip = 355 + 4.5 * np.sin((x - 765) * 0.038) ** 2 - 0.0016 * np.maximum(0, abs(x - 765) - 59) ** 2
    crease = fx * np.exp(-(((y - lip) / 2.65) ** 2)) * ss(15, 40, abs(x - 765))
    P[:, :, 2] -= 2.65 * crease
    P[:, :, 1] += 0.65 * fx * np.tanh((y - lip) * 0.38) * np.exp(-(((y - lip) / 6.5) ** 2))
    for X, Y, hand in [(676, 282, -1), (830, 279, 1)]:
        dx = (x - X) / 20.0
        dy = (y - Y) / 30.0
        r = np.hypot(dx, dy)
        P[:, :, 2] += fx * (5.3 * np.exp(-(((r - 1.17) * 3.5) ** 2)) - 10.0 * np.exp(-1.75 * r**2))
        P[:, :, 1] += fx * 6.0 * np.exp(-(((x - X + hand * 15.0) / 24) ** 2) - ((y - Y + 32) / 13.0) ** 2)
        # pit and nostril
        for X1, Y1, rx, ry in [(X + hand * 28, Y + 12, 8, 7), (760 + hand * 24, 323, 6, 4)]:
            P[:, :, 2] -= fx * 6.5 * np.exp(-(((x - X1) / rx) ** 2) - ((y - Y1) / ry) ** 2)
    return P


def grid(n, m):
    q = np.arange((n - 1) * m).reshape(-1, m)[:, :-1].reshape(-1, 1)
    return (q + np.array([0, m, 1, 1, m, m + 1])).astype("u4").reshape(-1, 3)


def normals(P):
    t = np.gradient(P, axis=0)
    b = np.gradient(P, axis=1)
    b[:, 0] = b[:, -1] = 0.5 * (P[:, 1] - P[:, -2])
    return norm(np.cross(t, b))


def body(k=5, m=144):
    t = np.linspace(0, 144, 144 * k + 1)
    a = np.linspace(-np.pi * 0.5, 1.5 * np.pi, m + 1)
    P = shell(t, a)
    P[:, -1] = P[:, 0]
    return P, normals(P), grid(len(t), len(a))


def horn(hand, k=48, m=48):
    cx, cy, depth = [(693, 266, 545), (811, 262, 537)][hand > 0]
    path = np.array(
        [
            [0, 0, 0, -6, 9],
            [0.16, 1, 12, 13, 13],
            [0.39, 8, 31, 28, 10],
            [0.67, 21, 56, 32, 7],
            [0.87, 25, 70, 28, 4.7],
            [1, 20, 81, 19, 0.38],
        ]
    )
    t = np.linspace(0.0, 1.0, k + 1)
    p = spline(path, t)
    C = p[:, :3] * [hand, 1, 1] + np.array([cx - 688, 376 - cy, depth])
    T = norm(np.gradient(C, axis=0))
    X = norm(np.cross(T, [0, 0, 1]))
    Y = norm(np.cross(X, T))
    a = np.linspace(0, math.tau, m + 1)[None, :]
    R = p[:, 3:4] * (1 + 0.075 * np.cos(5 * a + 1.3 * t[:, None]) + 0.022 * np.cos(10 * a))
    P = (
        C[:, None, :]
        + (R * np.cos(a))[:, :, None] * X[:, None, :]
        + (R * np.sin(a))[:, :, None] * Y[:, None, :]
    )
    P[:, -1] = P[:, 0]
    return P, normals(P), grid(k + 1, m + 1)


def eye(hand, k=40, m=64):
    x, y, z = [(676, 282, 563), (830, 279, 551)][hand > 0]
    t = np.linspace(-1.568, 1.568, k + 1)[:, None]
    a = np.linspace(0, math.tau, m + 1)[None, :]
    X = 18 * np.cos(t) * np.cos(a)
    Y = 29 * np.sin(t) + a * 0
    Z = 18 * np.cos(t) * np.sin(a)
    P = np.stack([x - 688 + X - hand * 0.091 * Y, 376 - y + Y, z + Z - 0.42 * Y - 0.29 * hand * X], axis=-1)
    P[:, -1] = P[:, 0]
    return P, normals(P), grid(k + 1, m + 1)


def meshes():
    return [body(), horn(-1), horn(1), eye(-1), eye(1)]


def matrices(yaw=0, pitch=0, scale=1):
    c, s = np.cos(yaw), np.sin(yaw)
    c2, s2 = np.cos(pitch), np.sin(pitch)
    M = np.array([[1, 0, 0], [0, c2, -s2], [0, s2, c2]]) @ np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])
    return (M.T * scale).astype("f4")


def view(meshes, yaw=0, pitch=0, scale=1, w=W, h=H):
    ctx = gl.create_standalone_context()
    program = ctx.program(
        vertex_shader="""#version 330
in vec3 p;in vec3 n;
uniform mat3 rotation;
out vec3 N;
out float z;
void main(){
 vec3 P=rotation*p;
 gl_Position=vec4(P.x/688.,P.y/376.,-P.z/1100.,1.);
 z=P.z;
 N=normalize(rotation*n);
}""",
        fragment_shader="""#version 330
in vec3 N;
in float z;
out vec4 col;
uniform vec3 albedo;
void main(){
 vec3 n=normalize(N);
 float s=dot(n,normalize(vec3(-.32,.8,.55)));
 float F=pow(1.-max(0.,n.z),4.);
 vec3 v=albedo*(.28+.6*max(0.,s)+.3*F)*(.80+.00042*z);
 col=vec4(v,z);
}""",
    )
    screen = ctx.simple_framebuffer((w, h), components=4, dtype="f4")
    screen.use()
    screen.clear(0, 0, 0, -5000)
    ctx.enable(gl.DEPTH_TEST)
    program["rotation"].write(matrices(yaw, pitch, scale).tobytes())
    for i, (P, N, I) in enumerate(meshes):
        program["albedo"].value = (0.87, 0.88, 0.905) if i == 0 else (0.87, 0.62, 0.22)
        vao = ctx.vertex_array(
            program,
            [(ctx.buffer(P.astype("f4")), "3f", "p"), (ctx.buffer(N.astype("f4")), "3f", "n")],
            index_buffer=ctx.buffer(I.astype("u4")),
        )
        vao.render()
    data = np.frombuffer(screen.read(components=4, dtype="f4"), dtype="f4").reshape(h, w, 4)[::-1]
    ctx.release()
    return data


def silhouette():
    m = ndi.binary_closing(np.max(source, axis=2) > 0.028, iterations=5)
    neg, _ = ndi.label(~m)
    # Fill only small dark areas between scales.
    m |= np.bincount(neg.ravel())[neg] < 1000
    return m


def read_tex(texture, x, y):
    return ndi.map_coordinates(texture, [y, x], order=1, mode="nearest")


def uv_at(t):
    return np.where(t < 16, t / 80, 0.2 + (t - 16) / 160)


def at_uv(u):
    return np.where(u < 0.2, 80 * u, 16 + 160 * (u - 0.2))


# Register the silhouette only near the rim, without pushing internal occlusions through one another.
def calibrate():
    sm = silhouette()
    signed = ndi.gaussian_filter(ndi.distance_transform_edt(sm) - ndi.distance_transform_edt(~sm), 3.0)
    gy, gx = np.gradient(signed)
    return signed, gx, gy


def fitted(t, a):
    P = shell(t, a)
    N = normals(P)
    x = P[:, :, 0] + 687.5
    y = 375.5 - P[:, :, 1]
    delta, gx, gy = [read_tex(A, x, y) for A in field]
    incidence = -(gx * N[:, :, 0] - gy * N[:, :, 1])
    w = ss(0.22, 0.89, incidence) * (1 - ss(6.0, 19.0, abs(delta))) * (1 - ss(0.055, 0.43, abs(N[:, :, 2])))
    P += N * (w * delta * 0.96)[:, :, None]
    P[:, -1] = P[:, 0]
    return P


def posed(k, m):
    P = fitted(np.linspace(0, 144, k * 144 + 1), np.linspace(-np.pi * 0.5, np.pi * 1.5, m + 1))
    return P, normals(P), grid(P.shape[0], P.shape[1])


def select_reference(P, N, depth, refined=False):
    # The front camera only contributes to texels passing the depth test.
    x = P[:, :, 0] + 688
    y = 376 - P[:, :, 1]
    z = P[:, :, 2]
    k = depth.shape[1] / W
    dz = read_tex(depth, k * x - 0.5, k * y - 0.5) - z
    projected = np.stack([read_tex(source[:, :, i], x - 0.5, y - 0.5) for i in range(3)], axis=-1)
    weight = (1 - ss(3.0, 11.0, dz)) * ss(-0.02, 0.295, N[:, :, 2])
    if refined:
        weight = (1 - ss(3.0, 6.0, dz)) * ss(-0.1, 0.10, N[:, :, 2])
    return projected, weight


# Distribute plates according to arc length and ambient occlusion from nearby coils.
sample_t = np.linspace(0, 144, 577)
center = spline(cage, sample_t)
rads = center[:, 3:5].mean(1)
arclen = np.linalg.norm(np.diff(center[:, :3], axis=0), axis=1)
units = np.r_[0, np.cumsum(arclen / (22.0 + rads[1:] * 0.275))]


def occlusion(P, t):
    q = P[::8, ::12]
    occ = np.zeros(q.shape[:2])
    for j in range(0, len(center), 7):
        d = center[j, :3] - q
        d2 = (d * d).sum(2)
        occ = np.maximum(
            occ, (rads[j] ** 2 / np.maximum(1, d2)) * ss(5, 9, abs(t[::8, None] - sample_t[j]))
        )
    return ndi.map_coordinates(
        occ,
        np.broadcast_arrays(np.arange(P.shape[0])[:, None] / 8.0, np.arange(P.shape[1])[None, :] / 12.0),
        order=1,
        mode="nearest",
    )


def body_maps(w, h, depth):
    a = (np.arange(h + 1) / h - 0.25) * math.tau
    A = a[None, :]
    out = np.empty((h, w, 3), "u1")
    relief = np.empty((h, w), dtype="f4")
    scales = np.array([w / 8192.0, h / 1024.0])
    size = np.maximum(3, np.rint(np.array([32.0, 38.0]) * scales).astype(int) | 1)

    def spread(data):
        for _ in range(3):
            data = ndi.uniform_filter(data, size=size, mode=("nearest", "wrap"))
        return data

    for i in range(0, w, 256):
        ux = (i + np.arange(-50, 306) + 0.5) / w
        t = at_uv(ux)
        P = fitted(np.clip(t, 0, 144), a)
        N = normals(P)
        raw, weight = select_reference(P, N, depth)
        # The reverse side carries offset rows of keeled, silver-edged plates.
        # Align the circumferential rows and reduce their length toward the tail.
        T = t[:, None]
        face = 1 - ss(9, 15, T)
        row = A * (32 / math.tau) + 0.21 * np.sin(T * 0.48) + 0.04 * np.sin(1.1 * T + 3 * A)
        u = (
            np.interp(T, sample_t, units)
            + 0.14 * np.sin(5 * A + 0.1 * T)
            + 0.031 * np.sin(11 * A - 0.55 * T)
        )
        yy = row - np.round(row)
        xx = ((u + 0.5 * (np.round(row) % 2) + 0.5) % 1) - 0.5

        # Each leaf overlaps the next two diagonally. Curve the rim from
        # the broad shoulder to the tip and cut a fine central keel.
        def edge_shape(x, y):
            return np.abs(x * 2.0) ** 1.46 + np.abs(y * 1.28) ** 1.58 * (1.0 + 0.94 * x)

        alt = xx - np.sign(xx) * 0.5
        alt_y = yy - np.sign(yy)
        d = edge_shape(xx, yy)
        alt_d = edge_shape(alt, alt_y)
        switch = d > alt_d
        X = np.where(switch, alt, xx)
        Y = np.where(switch, alt_y, yy)
        gap = np.where(switch, d - alt_d, np.minimum(alt_d - d, edge_shape(xx - np.sign(xx), yy) - d))
        D = 1.0 - np.minimum(1.0, np.maximum(0.0, gap) * 0.70)
        ridge = np.exp(-(((Y + 0.028 * np.sin(2.0 * X)) * 13) ** 2))
        edge = np.exp(-(((D - 0.837) / 0.074) ** 2))
        groove = ss(0.87, 0.98, D)
        key = N[:, :, 1] * 0.5 + 0.5
        cell = np.rint(u - X) * 2 + np.rint(row - Y) * 777
        grain = 0.5 + 0.5 * np.sin(113.5 * cell + np.sin(cell * 0.8))
        idx = np.int32(grain * 37) % 7
        mx, my, tilt = np.array(
            [
                [361, 516, 0.02],
                [414, 517, 0.04],
                [468, 512, 0.12],
                [386, 538, 0.01],
                [330, 561, -0.08],
                [383, 565, 0.05],
                [409, 587, 0.14],
            ]
        )[idx].transpose(2, 0, 1)
        sx = mx - X * 44.0 + Y * 2.0
        sy = my + Y * 18.0 + X * tilt * 44.0
        mt = np.stack([read_tex(source[:, :, i], sx, sy) for i in range(3)], axis=2)
        key2 = ss(0.48, 0.95, key)
        flicker = 0.05 * np.cos(row * 11.0 + u * 6.0) + np.sin(u * 5.0 + row * 3.0) * 0.07
        light_strip = np.exp(-(((N[:, :, 1] - 0.62 + 0.11 * np.sin(2 * A + T * 0.12)) / 0.25) ** 2))
        fleck = 1.0 + 0.085 * np.sin(u * 18 + row * 8) * np.cos(row * 14 - u * 7.0)
        tone = 0.135 + 0.19 * key2 + 0.13 * grain + 0.086 * ridge - 0.16 * D + flicker + 0.30 * edge
        base = tone[:, :, None] * np.array([0.96, 0.975, 1.035]) + mt * 0.70
        base += edge[:, :, None] * np.array([0.11, 0.076, 0.012])
        base *= ((0.81 + 0.06 * key + 0.38 * key2 + 0.33 * light_strip) * (1.0 - 0.8 * groove) * fleck)[
            :, :, None
        ]
        base *= np.clip(1.08 - occlusion(P, t) * 0.83, 0.13, 1.0)[:, :, None]
        blocked = (
            read_tex(
                depth, (P[:, :, 0] + 688) * depth.shape[1] / W, (376 - P[:, :, 1]) * depth.shape[0] / H
            )
            - P[:, :, 2]
        )
        base *= (1.0 - 0.51 * ss(8.0, 110.0, blocked) * ss(-0.32, 0.16, N[:, :, 2]))[:, :, None]
        relief_p = (1.0 - 0.62 * D + 0.25 * ridge + 0.06 * edge - 0.56 * groove + 0.17 * X) * (
            0.86 - 0.47 * face
        )
        # Register the actual scale boundaries instead of embossing a second pattern on the front.
        light = raw @ np.array([0.25, 0.59, 0.16])
        local = ndi.gaussian_filter(light, (5.0, 9.0))
        difference = light - local
        rp = 0.24 + 0.65 * np.tanh(3.5 * difference) + 0.28 * (light - 0.35)
        # Feather around self-occlusion, keep the eye-to-cheek join sharp.
        weight = weight * (0.61 + 0.39 * ndi.gaussian_filter(weight, (6 * w / 8192.0, 7 * h / 1024.0)))
        # Extend the illumination from the visible surfaces across the first
        # rows of hidden scales. Filter only samples passing the depth test.
        density = spread(weight)
        shade = spread(light * weight) / np.maximum(0.0001, density)
        mean = spread(base.mean(axis=2))
        gain = np.clip((0.012 + shade) / (0.018 + mean), 0.3, 2.3)
        base *= (1.0 + (gain - 1.0) * ss(0.003, 0.21, density))[:, :, None]
        wgt = weight[:, :, None]
        color = base * (1.0 - wgt) + np.clip(raw + 0.205 * difference[:, :, None], 0.0, 1.0) * wgt
        height = rp * weight + relief_p * (1.0 - weight)
        out[:, i : i + 256] = (
            (np.clip(color[50:-50, :-1], 0, 1) * 255 + 0.5).astype("u1").transpose(1, 0, 2)
        )
        relief[:, i : i + 256] = height[50:-50, :-1].T
    return out, relief


def part_maps(index, res, depth):
    hand = -1 if index % 2 == 0 else 1
    P, N, _ = (horn if index < 2 else eye)(hand, res, res)
    raw, w = select_reference(P, N, depth, True)
    if index < 2:
        t = np.arange(res + 1)[:, None] / res
        phi = np.linspace(0, 2 * np.pi, res + 1)[None, :]
        val = 0.48 + 0.15 * np.cos(phi * 5 + t * 1.3) + 0.23 * t + 0.15 * np.cos(9 * phi + 1.7 * t)
        base = val[:, :, None] * np.array([1.0, 0.937, 0.84])
    else:
        x = P[:, :, 0] - (674 - 688 if hand < 0 else 832 - 688)
        y = P[:, :, 1] - (376 - 282 if hand < 0 else 376 - 279)
        fiber = 1 + 0.13 * np.sin(63 * np.arctan2(y, x) + np.sin(np.hypot(x, y)))
        val = 0.71 * fiber * (1.0 - ss(0.65, 0.999, np.abs(y / 30)))
        val *= 0.06 + 0.94 * ss(1.3, 2.1, np.abs(x + 0.12 * hand * y) + 0.0027 * y * y)
        base = val[:, :, None] * np.array([1.0, 0.76, 0.39])
    color = raw * w[:, :, None] + base * (1 - w[:, :, None])
    normal_tex = np.zeros_like(w)
    return (np.clip(color[:-1, :-1], 0, 1) * 255 + 0.5).astype("u1").transpose(1, 0, 2), normal_tex[
        :-1, :-1
    ].T


def maps(w=4096, h=1024):
    parts = meshes()[1:]
    depth = view([posed(6, 168), *parts], w=W * 2, h=H * 2)[:, :, 3].copy()
    color, heights = body_maps(w, h, depth)
    np.save(root / "heights.npy", heights)
    Image.fromarray(color).save(root / "skin.png")
    for i in range(4):
        color, _ = part_maps(i, 512, depth)
        Image.fromarray(color).save(root / f"detail{i}.png")
    print("Baked", w, h)


def mesh_uv(i, k=8, m=192):
    if i == 0:
        p, nn, I = posed(k, m)
        u = uv_at(np.linspace(0.0, 144.0, k * 144 + 1))
        v = np.linspace(0.0, 1.0, m + 1)
        src = np.load(root / "heights.npy")
        q = np.stack(np.broadcast_arrays(v[None, :] * src.shape[0], u[:, None] * src.shape[1] - 0.5))
        c = ndi.map_coordinates(
            ndi.gaussian_filter(src, (1.7, 1.75), mode=("wrap", "nearest")), q, order=1, mode="grid-wrap"
        )
        taper = ss(0.02, 0.08, u) * (1.0 - ss(0.92, 1.0, u))
        # Keep the silhouette fitted to the photo as the ridges rise on each plate.
        rim = ss(0.04, 0.40, np.abs(nn[:, :, 2]))
        p += nn * ((c - 0.22) * taper[:, None] * 1.7 * rim)[:, :, None]
        p[:, -1] = p[:, 0]
        nn = normals(p)
    else:
        p, nn, I = meshes_d[i - 1]
        u, v = [np.linspace(0.0, 1.0, s) for s in p.shape[:2]]
    C = np.stack(np.broadcast_arrays(u[:, None], v[None, :]), axis=2)
    T = norm(np.gradient(p, axis=0))
    T = norm(T - nn * np.sum(T * nn, axis=2)[:, :, None])
    pos = p.reshape(-1, 3)
    nr = nn.reshape(-1, 3)
    uv = C.reshape(-1, 2)
    tg = np.concatenate([T.reshape(-1, 3), np.ones((len(pos), 1))], axis=1)
    # Close the ends at the snout and tip. The small end rings avoid singular normals.
    for j, sign in [(0, -1), (-1, 1)]:
        idx = len(pos)
        pos = np.vstack([pos, p[j, :-1].mean(axis=0)])
        axis = norm(T[j, :-1].mean(axis=0) * sign)
        nr = np.vstack([nr, axis])
        tg = np.vstack([tg, [*norm(p[j, 0] - p[j, :-1].mean(axis=0)), 1]])
        uv = np.vstack([uv, [(0 if j == 0 else 1), 0.5]])
        start = 0 if j == 0 else (p.shape[0] - 1) * p.shape[1]
        cap = np.array([[idx, start + q, start + q + 1] for q in range(p.shape[1] - 1)])
        I = np.vstack([I, cap if j == 0 else cap[:, ::-1]])
    return pos / 600, nr, tg, uv, I


meshes_d = meshes()[1:]


def build_model(out):
    views = []
    access = []
    images = []
    textures = []
    mats = []
    geos = []
    nodes = []
    binary = bytearray()

    def blob(raw, mode=None):
        while len(binary) % 4:
            binary.append(0)
        v = {"buffer": 0, "byteOffset": len(binary), "byteLength": len(raw)}
        if mode:
            v["target"] = mode
        views.append(v)
        binary.extend(raw)
        return len(views) - 1

    def attr(a, kind, comp=5126, position=False):
        data = np.ascontiguousarray(a, dtype="<f4" if comp == 5126 else "<u4")
        acc = {
            "bufferView": blob(data.tobytes(), 34962 if comp == 5126 else 34963),
            "componentType": comp,
            "count": len(data),
            "type": kind,
        }
        if position:
            acc.update(min=data.min(axis=0).tolist(), max=data.max(axis=0).tolist())
        access.append(acc)
        return len(access) - 1

    def texture(A, name):
        f = io.BytesIO()
        Image.fromarray(A).save(f, format="JPEG", quality=97, subsampling=0)
        images.append({"name": name, "bufferView": blob(f.getvalue()), "mimeType": "image/jpeg"})
        textures.append({"source": len(images) - 1, "sampler": 0})
        return {"index": len(textures) - 1}

    for i, name in enumerate(
        ["Silver keeled scales", "Left brow horn", "Right brow horn", "Left amber eye", "Right amber eye"]
    ):
        P, N, T, U, I = mesh_uv(i)
        attrs = {
            "POSITION": attr(P, "VEC3", position=True),
            "NORMAL": attr(N, "VEC3"),
            "TEXCOORD_0": attr(U, "VEC2"),
        }
        indices = attr(I.ravel(), "SCALAR", 5125)
        color = np.asarray(Image.open(root / ("skin.png" if not i else f"detail{i - 1}.png")))
        albedo = texture(color, name)
        metal, rough = (0.82, 0.4) if i == 0 else ((0.78, 0.26) if i <= 2 else (0.23, 0.195))
        mat = {
            "name": name,
            "pbrMetallicRoughness": {
                "baseColorTexture": albedo,
                "baseColorFactor": [0.24, 0.24, 0.24, 1.0],
                "metallicFactor": metal,
                "roughnessFactor": rough,
            },
            "emissiveTexture": albedo,
            "emissiveFactor": [0.77, 0.77, 0.77],
        }
        if i == 0:
            attrs["TANGENT"] = attr(T, "VEC4")
            height = ndi.gaussian_filter(np.load(root / "heights.npy"), 0.95)
            dv, du = np.gradient(height)
            normals = norm(np.stack([-du * 1.3, -dv * 1.9, np.ones_like(du)], axis=2))
            mat["normalTexture"] = texture(
                (normals * 127.5 + 128).clip(0, 255).astype("u1"), "Raised keels"
            )
        mats.append(mat)
        geos.append(
            {"name": name, "primitives": [{"attributes": attrs, "indices": indices, "material": i}]}
        )
        nodes.append({"name": name, "mesh": i})
    nodes.append({"name": "Horned viper", "children": [0, 1, 2, 3, 4]})
    nodes.append({"name": "Reference view", "camera": 0, "translation": [0.0, 0.0, 3.0]})
    cam = {
        "type": "orthographic",
        "name": "Reference view",
        "orthographic": {"xmag": 688 / 600, "ymag": 376 / 600, "znear": 0.1, "zfar": 10.0},
    }
    obj = {
        "asset": {"version": "2.0", "generator": "Horned viper | Sumip Chaudhary"},
        "scene": 0,
        "scenes": [{"name": "Metal Snake", "nodes": [5, 6]}],
        "nodes": nodes,
        "cameras": [cam],
        "meshes": geos,
        "materials": mats,
        "images": images,
        "textures": textures,
        "samplers": [{"magFilter": 9729, "minFilter": 9987, "wrapS": 33071, "wrapT": 10497}],
        "buffers": [{"byteLength": len(binary)}],
        "bufferViews": views,
        "accessors": access,
    }
    j = json.dumps(obj, separators=(",", ":")).encode()
    j += b" " * (-len(j) % 4)
    binary.extend(b"\0" * (-len(binary) % 4))
    glb = (
        struct.pack("<4sIII4s", b"glTF", 2, 28 + len(j) + len(binary), len(j), b"JSON")
        + j
        + struct.pack("<I4s", len(binary), b"BIN\0")
        + binary
    )
    out.write_bytes(glb)
    print("Exported", out, len(glb), "bytes")


def web_model(folder):
    folder.mkdir(exist_ok=True)
    specs = [posed(2, 48), horn(-1, 24, 48), horn(1, 24, 48), eye(-1, 24, 48), eye(1, 24, 48)]
    data = []
    for pos, N, _ in specs:
        # 16-bit fixed-point positions, two bytes per octahedral normal.
        d = N / np.maximum(1e-8, np.sum(abs(N), axis=2, keepdims=True))
        xy = d[:, :, :2]
        lower = (1.0 - abs(xy[:, :, ::-1])) * np.where(xy >= 0, 1, -1)
        uv = np.rint(127.5 * (1 + np.where(d[:, :, 2:] < 0, lower, xy))).clip(0, 255).astype("i4")
        packed = uv[:, :, 0] + 256 * uv[:, :, 1]
        vtx = np.concatenate([np.rint(pos * 32.0), packed[:, :, None]], 2).astype("i4").astype("<i2")
        data.append(vtx)
    geom = np.concatenate(data)
    assert geom.shape == (389, 49, 4)
    geom.tofile(folder / "viper-surface.bin")

    # Generate the single game-resolution colour atlas with gutters around each island.
    depth = view([posed(6, 168), *meshes_d], w=W * 2, h=H * 2)[:, :, 3].copy()
    atlas = np.zeros((1024, 3072, 3), dtype="u1")
    skin, _ = body_maps(3072, 768, depth)
    atlas[:768] = skin
    for i in range(4):
        face, _ = part_maps(i, 248, depth)
        atlas[768:, i * 256 : i * 256 + 256] = np.pad(face, ((4, 4), (4, 4), (0, 0)), mode="edge")
    Image.fromarray(atlas).save(folder / "viper-scales.webp", quality=83, method=5)


def load_model(file):
    f = file.read_bytes()
    length = struct.unpack_from("<I", f, 12)[0]
    g = json.loads(f[20 : 20 + length])

    def blob(i):
        view = g["bufferViews"][i]
        offset = 28 + length + view["byteOffset"]
        return f[offset : offset + view["byteLength"]]

    def vals(i):
        acc = g["accessors"][i]
        return np.frombuffer(
            blob(acc["bufferView"]), dtype="f4" if acc["componentType"] == 5126 else "u4"
        ).reshape(acc["count"], -1)

    def texture(i):
        return np.asarray(Image.open(io.BytesIO(blob(g["images"][i]["bufferView"]))))

    for mesh in g["meshes"]:
        prim = mesh["primitives"][0]
        m = g["materials"][prim["material"]]
        rgb = texture(m["emissiveTexture"]["index"])
        nmap = (
            texture(m["normalTexture"]["index"])
            if "normalTexture" in m
            else np.array([[[128, 128, 255]]], dtype="u1")
        )
        yield {k: vals(b) for k, b in prim["attributes"].items()}, vals(prim["indices"]), rgb, nmap


def preview(file, poses, w=W, h=H, video=None):
    ctx = gl.create_standalone_context()
    program = ctx.program(
        vertex_shader="""#version 330
in vec3 p;in vec3 n;in vec4 t;in vec2 tex;
uniform mat3 rotation;
out vec2 uv;
out vec3 N,T;
void main(){
 vec3 P=rotation*p;
 gl_Position=vec4(P.x*600./688.,P.y*600./376.,-P.z*.52,1.);
 uv=tex;N=normalize(rotation*n); T=normalize(rotation*t.xyz);
}""",
        fragment_shader="""#version 330
in vec3 N,T;
in vec2 uv;
out vec4 col;
uniform sampler2D skin;
uniform sampler2D bump;
uniform float accent;
void main(){
 vec3 n=normalize(N);vec3 t=normalize(T);
 vec3 d=texture(bump,uv).xyz*2.-1.;
 n=normalize(mat3(t,cross(n,t),n)*d);
 vec3 c=texture(skin,uv).rgb;
 vec3 ref=reflect(vec3(0,0,-1),n);
 float rim=pow(1.-clamp(n.z,0.,1.),4.);
 float a=smoothstep(.73,.97,dot(ref,normalize(vec3(-.38,.9,.4))));
 float b=smoothstep(.89,.99,dot(ref,normalize(vec3(.7,.64,-.25))));
 float l=clamp(dot(n,normalize(vec3(.35,.83,.3))),0.,1.);
 vec3 tint=vec3(.95,.96,1.);
 vec3 rgb=c*(.89 + .085*l+.12*a+.18*b)+vec3(.04,.045,.06)*rim;
 rgb+=accent*tint*(.12*a+.085*b+.073*rim);
 col=vec4(rgb,1.);
}""",
    )
    screen = ctx.simple_framebuffer((w, h), components=4, samples=4)
    flat = ctx.simple_framebuffer((w, h), components=4)
    ctx.enable(gl.DEPTH_TEST | gl.CULL_FACE)

    def tex(data):
        img = ctx.texture((data.shape[1], data.shape[0]), 3, data.tobytes())
        img.repeat_x = False
        img.build_mipmaps()
        img.anisotropy = 8.0
        return img

    models = []
    for geom, I, C, B in load_model(file):
        pos = geom["POSITION"]
        if "TANGENT" not in geom:
            geom["TANGENT"] = np.tile(np.array([1, 0, 0, 1], dtype="f4"), (len(pos), 1))
        layout = [
            (ctx.buffer(geom[a].tobytes()), str(geom[a].shape[1]) + "f", attr)
            for a, attr in zip(["POSITION", "NORMAL", "TANGENT", "TEXCOORD_0"], ["p", "n", "t", "tex"])
        ]
        vao = ctx.vertex_array(program, layout, index_buffer=ctx.buffer(I.tobytes()))
        models.append((vao, tex(C), tex(B)))
    program["skin"].value = 0
    program["bump"].value = 1
    for i, (yaw, pitch, scale) in enumerate(poses):
        screen.use()
        screen.clear(0, 0, 0, 0)
        program["rotation"].write(matrices(yaw, pitch, scale).tobytes())
        program["accent"].value = min(1, abs(yaw) * 1.4 + abs(pitch) * 1.2)
        for vao, C, B in models:
            C.use(0)
            B.use(1)
            vao.render()
        ctx.copy_framebuffer(flat, screen)
        data = np.frombuffer(flat.read(components=4), dtype="u1").reshape(h, w, 4)[::-1]
        if video is not None:
            video.write(data[:, :, :3].tobytes())
            continue
        Image.fromarray(data[:, :, :3]).save(root / ("front.png" if i == 0 else "angle.png"))
        if source is not None and yaw == 0 and w == W:
            m = silhouette()
            vis = data[:, :, 3] > 127
            print(
                "IoU",
                np.sum(m & vis) / np.sum(m | vis),
                "color MAE",
                np.mean(abs(source[m & vis] * 255 - data[:, :, :3][m & vis])),
            )
    ctx.release()


def spin(count):
    for frame in range(count):
        t = math.tau * frame / count
        yaw = t - 0.55 * math.sin(t)
        pitch = 0.065 * math.sin(2 * yaw) - 0.17 * math.sin(yaw * 0.5) ** 2
        scale = 1.0 - 0.08 * math.sin(yaw * 0.5) ** 2 - 0.085 * math.sin(yaw) ** 2
        yield yaw, pitch, scale


def turntable(model):
    dest = root / "turntable.mp4"
    command = [
        "ffmpeg",
        "-v",
        "error",
        "-y",
        "-f",
        "rawvideo",
        "-pix_fmt",
        "rgb24",
        "-s",
        f"{W}x{H}",
        "-framerate",
        "30",
        "-i",
        "pipe:0",
        "-an",
        "-c:v",
        "libx264",
        "-preset",
        "fast",
        "-crf",
        "16",
        "-pix_fmt",
        "yuv420p",
        "-movflags",
        "+faststart",
        str(dest),
    ]
    with subprocess.Popen(command, stdin=subprocess.PIPE) as ff, ff.stdin:
        preview(model, spin(360), video=ff.stdin)
    if ff.returncode:
        raise RuntimeError("FFmpeg failed to encode the turntable")
    print("Exported", dest)


def main():
    global root, source, field
    parser = argparse.ArgumentParser(description=__doc__)
    inputs = parser.add_mutually_exclusive_group(required=True)
    inputs.add_argument("--reference", type=Path, help="Original front reference PNG for reconstruction")
    inputs.add_argument("--model", type=Path, help="Render an existing GLB created by this script")
    parser.add_argument(
        "--output", type=Path, default=Path("viper-build"), help="Destination for baked assets and previews"
    )
    parser.add_argument("--turntable", action="store_true", help="Render a twelve second full rotation")
    args = parser.parse_args()
    root = args.output
    root.mkdir(parents=True, exist_ok=True)
    source = None
    if args.reference:
        with Image.open(args.reference) as ref:
            if ref.size != (W, H):
                parser.error("The control cage expects the original 1376 x 752 PNG")
            source = np.asarray(ref.convert("RGB")).astype("f4") / 255
        field = calibrate()
        web_model(root)
        maps(8192, 1024)
        model = root / "metal-viper.glb"
        build_model(model)
    else:
        model = args.model
    preview(model, [(0.0, 0.0, 1.0), (0.18, 0.08, 0.96)])
    if args.turntable:
        turntable(model)


if __name__ == "__main__":
    main()
