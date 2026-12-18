# Portfolio handoff

Updated 2026-12-18 in Kathmandu. Keep this file current at meaningful milestones, before a context handoff, and when work stops. Start by reading it and checking the working tree. Preserve unrelated edits.

## Current checkpoint

18 December 2026, Kathmandu. Native-pixel tablet films shipped in a82f3ce. Live QA found cold-start skips and whole films returned to two-byte probes. Added a Pages range handler for just the four film URLs, bounded startup buffering, and a playback clock check. See [QA notes](planned/viper-hero/qa.md). Keep tests silent.

Build, all 24 local range cases, WebKit tablet playback in both themes and orientations, and Chrome control tests passed. The additional WebKit light landscape check measured 22 ms peak clock lag. Chrome currently drops frames here even on a bare video page. No physical iPad available. Next deploy via GitHub main, verify both domains, then check live WebKit and Chrome.

## Where to resume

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
