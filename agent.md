# Portfolio handoff

Updated 2026-12-16 in Kathmandu. Keep this file current at meaningful milestones, before a context handoff, and when work stops. Start by reading it and checking the working tree. Preserve unrelated edits.

## Current checkpoint

16 December 2026, Kathmandu. The complete portfolio is on GitHub in `zer0vox/portfolio-minima`. Cloudflare Pages builds `main` automatically with `npm run build` and publishes `dist`. The first attempt failed because it tried to publish the whole repository, including the offline GLB. The production settings were corrected and Tailwind now scans the app source only. GitHub confirmed success for [1fb5064](https://github.com/zer0vox/portfolio-minima/commit/1fb5064eb27918d4aa5cfa2ba210df7970c8baa3), deployed by Pages as `8fcfa534`. Documentation-only commits can advance the deployment ID without changing the site.

Both https://sumip1.is-a.dev/ and https://portfolio-minima.pages.dev/ served the same HTML and 24 public asset files as the clean build. The app entry is `index-BdpT2M4J.js`. Each domain passed 17 one-year cache rules and 17 conditional 304 checks. Chromium transferred zero bytes for the 11 snake and project assets on repeat. Cloudflare served them through KTM without reporting individual edge cache hits.

Live QA passed 45 exits, three pacing tests, 1,374 layouts, 28 pixel-identical WebKit screenshots, rotation, context recovery, motion file fallback 210 shader poses and 188 lettering checks. Full results and the verification commands are in [the QA report](planned/viper-hero/qa.md). WebKit on Windows still showed some long gaps. The remaining hardware check is Safari on a large physical iPad in both orientations and themes, including replay.

The A + D hero tracks the cursor and slips behind SUMIP on click, tap or keyboard activation. It resets after leaving the viewport. Keep the camera fixed, preserve `src/assets/`, and keep the model and design studies outside the browser bundle.

## Where to resume

- The source is the user's 1376 × 752 PNG named `xPRPBw5QIq08rhZuCKsdemN65gCfneKyn2M3hyAfkAU.png` in Downloads. The original file remains unchanged.
- `models/build_viper.py` builds the model offline. With NumPy, SciPy, Pillow, ModernGL, OpenGL 3.3 and FFmpeg available, run the following from the repository root in PowerShell. Omit `--turntable` if FFmpeg is unavailable.

```powershell
py models/build_viper.py --model models/metal-viper.glb --turntable --output "$env:TEMP/viper-preview"
py models/build_viper.py --reference "$HOME/Downloads/xPRPBw5QIq08rhZuCKsdemN65gCfneKyn2M3hyAfkAU.png" --output "$env:TEMP/viper-build"
```

- The GLB contains a posed body, two swept horns, two amber eyes and a camera named `Reference view`. The scale texture uses the PNG on visible surfaces. The depth and hidden scales are reconstructed. Side angles can reveal transitions. There is no skeleton or animation track in this file.
- The hero opens with the coiled viper. `src/components/Hero.tsx` loads the scene lazily. `viperScene.ts` handles gaze, activation, the 1.15-second exit and cleanup. `viperShaders.ts` deforms the model with a fixed camera. `viper.ts` loads the mesh, rig and atlases under `src/assets/`. The GLB stays outside the site bundle.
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
