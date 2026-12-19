# Portfolio handoff

Updated 2026-12-19 in Kathmandu. Keep this file current at meaningful milestones, before a context handoff, and when work stops. Start by reading it and checking the working tree. Preserve unrelated edits.

## Current checkpoint

19 December 2026, Kathmandu. Signature release 0929d6f deployed via Cloudflare Pages 65349161. Both live hosts and the codex/no-snake preview serve index-CacUYtfA.js. main and codex/no-snake share the same release. Original codex/one-of-a-kind remains at 676e029. The player waits for buffering and steady paints, defers offscreen covers and synchronizes the signature landing. All four MP4s are byte-identical. Slow connections retain the 5.5 s homepage fallback.

Final muted live QA passed. Six Chrome cold plays (desktop and phone twice, light tablets both orientations) had zero dropped frames and no waits. Four WebKit tablet runs had no waits or layout shifts, with 5–32 ms peak lag. Windows WebKit supplies no frame counts. Physical iPad Safari remains unverified. Earlier host standby affected Chrome pacing even on a bare video. Controls, delayed metadata regression, 7 layouts per engine, 4 form layouts without submissions, 24 ranges, 20 revalidations and zero warm bytes for 7 images passed. Cloudflare analytics confirmed hits for all 20 assets and zero visitor 5xx on checked routes. Build, inbox mocks and diff checks passed. See [QA instructions](film/README.md#live-delivery). Keep QA silent. No known release blockers. Unrelated viper film drafts stay local.

## Earlier intro release

18 December 2026, Kathmandu. GitHub main 6031499 and both Cloudflare Pages domains serve index-CRxom3WJ.js. Cut VIII uses unchanged camera coordinates, native tablet crops and bounded buffering. Only the four hashed movies use the range handler. Both live domains answered the two-byte probe with HTTP 206. Keep QA silent. See [QA notes](planned/viper-hero/qa.md).

Build and diff checks passed. Live sumip1.is-a.dev passed 24 byte-range cases, 23 cache rules, warm browser reuse (0 bytes for 11 assets), controls, viper input and all four WebKit tablet runs plus a light landscape repeat. No waits or shifts. Peak WebKit clock lag 47–152 ms. Windows WebKit has no frame counts here. Cloudflare did not report edge hits. Chrome had no waits but dropped 14–19 frames per live run, and also dropped frames on a bare movie. A blank Chrome tab measured 56.3 Hz. Next verify on physical iPad Safari and retest Chrome on an independent display. No deployment pending.

## Original edition references (one-of-a-kind)

- The source is the user's 1376 × 752 PNG named `xPRPBw5QIq08rhZuCKsdemN65gCfneKyn2M3hyAfkAU.png` in Downloads. The original file remains unchanged.
- `models/build_viper.py` builds the model offline. With NumPy, SciPy, Pillow, ModernGL, OpenGL 3.3 and FFmpeg available, run the following from the repository root in PowerShell. Omit `--turntable` if FFmpeg is unavailable.

```powershell
py models/build_viper.py --model models/metal-viper.glb --turntable --output "$env:TEMP/viper-preview"
py models/build_viper.py --reference "$HOME/Downloads/xPRPBw5QIq08rhZuCKsdemN65gCfneKyn2M3hyAfkAU.png" --output "$env:TEMP/viper-build"
```

- The GLB contains a posed body, two swept horns, two amber eyes and a camera named `Reference view`. The scale texture uses the PNG on visible surfaces. The depth and hidden scales are reconstructed. Side angles can reveal transitions. There is no skeleton or animation track in this file.
- The hero opens with the coiled viper. `src/components/viperInteraction.ts` handles input, replay and lazy loading. `viperScene.ts` handles idle, gaze and the timed exit. `viperShaders.ts` keeps the camera fixed. `viper.ts` loads the mesh, rig and atlases. The GLB stays outside the bundle.
- Run `node scripts/check-viper-input.mjs` against Pages locally or with `QA_ORIGIN` set. Rebuild the fallback clips after changing the rig or shader with `node scripts/bake-viper-fallback.mjs` on a machine with hardware WebGL, Playwright Chromium and FFmpeg with libwebp_anim.
- Keep the navbar, six-project carousel and artwork. Cache Stampede is hidden. The φ control and duplicate About job line are removed. The engineering headline is in the hero. MandaapX remains in Experience and the CV.

## Slither assets

- `models/bake_motion.py` reads `models/exit.json`, relaxes the 3D spine and packs 65 poses into the 289 × 130 half-float texture. Each ring stores its centre, shadow and rotation quaternion. The baked files are included in the site. The normal site build requires no Python.
- The supplied images have local copies under `planned/viper-hero/references/`. Rebuild to a temporary path to compare first.

```powershell
py models/bake_motion.py --output "$env:TEMP/viper-motion.bin"
py models/bake_dorsal.py --reference planned/viper-hero/references/overhead.png --output "$env:TEMP/viper-dorsal.webp"
```

## Checks so far

- Set `$env:QA_ORIGIN="https://sumip1.is-a.dev"` for live checks. Leave it unset for local checks. Run `npm.cmd run build`, then `npx.cmd wrangler pages dev dist --ip 127.0.0.1 --port 8788` and in a second terminal `npm.cmd run qa:assets`. Vite preview does not apply Pages headers. See `planned/viper-hero/qa.md` for the results.

- Run `npm.cmd run qa:viper` after building, optionally adding `-- firefox` or `-- webkit`. The suite verifies the WebGL viewport and the logical 4:3 composition independently. The layout sweep passed 458 sizes per engine. WebKit tested seven tablet sizes in both themes with zero drift. All four buffer edges stayed transparent in 280 sampled frames. Chromium verified 210 shader poses with under 0.004% diameter variation, 188 occlusion frames, touch and failure recovery.
- `npm.cmd run build` passed. Rebuild after edits. Start the local preview with `npm.cmd run preview -- --host 127.0.0.1 --port 5173 --strictPort`.
- The glTF validator reported no errors or warnings. Reimporting all five meshes confirmed closed surfaces and consistent winding. The rendered front silhouette had about 98.9% intersection over union with the estimated source mask. This describes one camera angle only.
- Rebuilding from the original PNG reproduced the GLB, `viper-scales.webp` and `viper-surface.bin` with identical SHA-256 hashes. The verified environment used NumPy 2.5.5, SciPy 1.18.1, Pillow 12.2.0 and ModernGL 5.13.0. The separate `metal-viper.webp` fallback is a 1152 × 864 render of the resting coil.
- Ruff, Impeccable and both offline jsdom suites passed. Covered pointer, tap, drag cancellation, keyboard focus, repeated input, offscreen reset, context recovery, reduced motion, data saver and carousel access.
- Offline GPU checks covered 645 gaze and exit combinations and framing at nine viewport sizes. Lighting converged from different glances and the viper cleared the final frame. Maximum spine length change was 0.95%. The production motion texture matched the offline bake by SHA-256. FFmpeg decoded the preview.
