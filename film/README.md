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

For active downloads the player waits for the original file and the first frame to settle. After four seconds it can also start with seven seconds buffered if the browser reports enough data for playback. That covers over 95% of each current encode. Native players that defer preloading have a separate startup path. The 5.5-second startup deadline still releases the homepage on slow connections. All paths keep the original movie dimensions, audio and playback rate.

```powershell
npm run build
npm run qa:motion
npm run qa:intro -- --cold
npm run qa:intro -- --chromium-shell --cold
npm run qa:intro -- --controls
npm run qa:intro -- webkit --tablets
```

## Live delivery

Build the deployed revision first. These checks use the files in `dist` to verify what Pages returns.

```powershell
$env:QA_ORIGIN = "https://sumip1.is-a.dev"
npm run qa:assets
node scripts/check-intro-ranges.mjs
npm run qa:cdn
```

`qa:assets` checks file contents, HTTP revalidation and repeat browser visits. Pages can omit `CF-Cache-Status` and `Age` on the public response while [recording cache lookups separately](https://developers.cloudflare.com/cache/concepts/cache-responses/#noneunknown).

`qa:cdn` reads Cloudflare account analytics using `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` from the environment. Keep the credentials out of the repo. It looks for hits on each current asset over the last 30 minutes and checks for errors delivered to visitors. The data can be sampled or delayed. If coverage is incomplete, check the deployed filenames, then retry after analytics catches up.
