# The Signature

The local tag `one-of-a-kind` preserves the original release with the metal viper. The `codex/no-snake` branch replaces both the film and the homepage artwork. A normal `npm run build` uses the four finished MP4s and does not require Python or a GPU.

## Offline film

The source plates are the two painted night landscapes, daytime silk, Sumip’s signature alpha and the original stereo score. The shader draws the brass dial and folds the painted pages. The signature is part of every video frame. At eight seconds, `src/intro.ts` matches the ink to the live header SVG using the actual video crop. Keep the shader and the handoff in sync if changing the ink’s size.

To render again, install Python 3.12, ModernGL, Pillow and FFmpeg with libx264. Use an OpenGL 3.3 machine and run from the repository root.

```powershell
py -3.12 film/render.py --preview
py -3.12 film/render.py
```

Review the two frame sheets and the four movies in `previews.local`. After approval, copy the four `intro-*.mp4` files to `src/assets`. Each file should be 300 frames at 30 fps, under 25 MiB. Tablet files are native center crops of their desktop and mobile counterparts.

## Local review

Use `npm run dev` to edit. Add `?intro=1#top` to replay, or open `#projects` to bypass the film. The film starts muted. Reduced motion skips both the intro and the scroll effects. Use the local Pages setup in [backend/README.md](../backend/README.md) to test forms. The original viper tests apply only to the saved edition.

```powershell
npm run build
npm run qa:motion
npm run qa:intro -- webkit --tablets
```
