# Viper hero browser QA

## Cut VIII on 18 December 2026

The player selects a single video according to viewport shape. For tablet proportions the player can omit rows or columns outside the visible frame. The two new sources come directly from the lossless masters, with no resize, retiming or change of lens. The signature uses the uncropped camera coordinates when it meets the live header.

| Tablet source | Encoded size | Bytes | Previous SSIM | Tablet SSIM |
| --- | --- | ---: | ---: | ---: |
| Portrait | 1080 × 1584 | 14,542,084 | 0.98454 | 0.98572 |
| Landscape | 1616 × 1080 | 15,263,689 | 0.98069 | 0.98103 |

SSIM compares the same centered region of each image through frame 240 against the corresponding lossless RGB master converted to BT.709 YUV420p. The previous files used 1080 × 2400 and 1920 × 1080. The updated full-frame desktop and phone encodes measured 0.98158 and 0.98629 respectively, up from 0.98108 and 0.98583. All four streams share the same AAC payload and run at 30 fps for ten seconds.

Local WebKit tablet playback reported zero waits in both themes and orientations. The final desktop, phone and light tablet WebKit run also completed without waits. Chrome dropped frames on a busy host. The repeat desktop and tablet runs and the isolated phone rerun each reported zero drops and zero layout shift. The local Pages server passed 23 cache rules and the repeat visit requested no film.

On the first release, production served the entire movie for a two-byte probe, and cold playback occasionally skipped or stalled. The Pages build now routes just the four current movie paths to a range handler. The player lets the browser fill its initial buffer through the mural before starting, with a bounded fallback for native players that only load on play. All four local WebKit tablet runs on this configuration completed without a wait or a layout shift.

Run these checks serially after `npm run build`. Leave `QA_ORIGIN` unset for Vite preview, or set it to the site under test. The cache and range checks require Pages. The test player uses zero volume and toggles the sound control only while paused.

```powershell
node scripts/check-intro.mjs webkit --tablets --cold
node scripts/check-intro.mjs --width=390 --cold
node scripts/check-intro.mjs
node scripts/check-intro.mjs webkit
node scripts/check-intro-ranges.mjs
node scripts/check-assets.mjs
```

The tablet suite opens a fresh browser at 2× pixel density in each orientation, at 1024 × 1366 in light mode and 1032 × 1376 in dark mode. It checks playback waits, source selection, the signature's center and size, access to the viper and the project viewer. Windows WebKit does not report decoded frame counts in this setup. Its results are emulation, and physical iPad Safari remains unverified.

## Live checks on 17 December

[Commit 91e5fbb](https://github.com/zer0vox/portfolio-minima/commit/91e5fbb307fde4bb2f7fde951e8ce789b4e510ec) shipped through [Cloudflare Pages 5081c7e7](https://5081c7e7.portfolio-minima.pages.dev/). The [custom domain](https://sumip1.is-a.dev/#top) and [Pages domain](https://portfolio-minima.pages.dev/) served the same HTML and 26 public files as the build. Each passed all 19 immutable caching rules. Chromium transferred zero bytes for the 11 standard snake and project assets on repeat visits. Cloudflare did not expose an edge hit status for the sampled files.

All three engines passed 26 exit and replay cases each, including both themes and orientations on the large tablet layouts. The live WebKit renderer matched the original in 190 pose comparisons. The camera, canvas resolution and lettering stayed fixed throughout each exit. The separate WebKit repeat opened a fresh page per size and ran one tap and one scroll in each theme.

The table shows median elapsed time between the last resting draw and the final draw for the large tablet cases. Each main run includes one extra tap replay. The duration can include an interval of idle time before the input. These are Windows Playwright results.

| Live run | Tap | Scroll |
| --- | ---: | ---: |
| Chromium | 1,175 ms | 1,184 ms |
| Firefox | 1,215 ms | 1,196 ms |
| WebKit | 1,852 ms | 1,632 ms |
| WebKit, fresh pages | 1,562 ms | 1,475 ms |

WebKit still missed the smoothness goal. One portrait tap took 4,703 ms. Free physical memory on the host dipped to about 208 MiB during the first WebKit run. The fresh-page repeat still had stalls. A hardware Safari test is needed to assess actual iPads.

The first delayed-download test failed its fixed-time reversal check. The traced rerun passed reversal but missed a fallback replay frame. The updated test reverses at the first positive shader pose and checks that the exit reaches its final pose before resetting. The final run passed the delayed swipe, reactivation, WebGL-disabled and missing-file cases. The fallback screenshot checks are timing-sensitive.

## Large iPad scroll and tap

The large 2× layout keeps the same 4:3 camera, two texture maps, multisampling, 65 poses and 1,150 ms timeline. Its drawing surface stays fixed throughout each exit. Removing transparent pixels only at the top and right keeps the raster origin fixed. The shadow retains its original blur grid. Once the head clears the name, the renderer skips the eyes, horns and body strips below the zero-alpha plane. It limits the shadow blend to the part of the surface that can receive it.

The exit reuses the resting image on the first callback. The motion clock averages adjacent intervals before estimating the cadence. The compact header waits until the exit finishes or leaves the viewport on large 2× layouts. Its controls and native scrolling remain available. Viewport changes invalidate the renderer before its next draw.

In a WebKit comparison with the prior release, 19 poses at five artwork widths in both themes matched across 374,456,560 pixels, with no clipped pixels or nontransparent edges. The comparison included the shadow. A version that changed surface dimensions during the exit caused intermittent stalls and was discarded.

The regression suite covers both scroll and tap at 1024 × 1366, 1366 × 1024, 1032 × 1376 and 1376 × 1032 in light and dark themes. It accounts for document scroll while checking the fixed camera, canvas density, headline geometry and replay. It verifies the header compacts after the scroll. Under alternating 16/50 ms callbacks, the largest change between interior pose steps fell from 15.2 to 2.3 ms. That measurement describes the animation clock, not physical display performance.

## Earlier idle motion and scroll activation

The first deployment drew no new frames at rest in 1.5 seconds in Chromium, installed Chrome and WebKit. It only reacted to a pointer move or button activation. Without WebGL it stayed on the poster.

[Commit 79955b6](https://github.com/zer0vox/portfolio-minima/commit/79955b69c9e291391d199a3fc288d4342d21a20c) deployed as [6217adb8](https://6217adb8.portfolio-minima.pages.dev/). Both public domains serve `index-CXHm49rS.js`. The viper now opens in the reference pose. Its head and neck move subtly on a six-second cycle. A downward scroll of 12 CSS pixels or a click, tap, Enter or Space starts one timed exit. Further wheel events leave it running on its own clock. Scrolling back to the top restores the viper, even after a short scroll that never left the hero. A reduced-motion or data-saving preference keeps the still until explicit activation.

The live desktop Chromium test at 1440 × 900 produced 70 frames over 1,149 ms with a 95th percentile frame interval of 18 ms. The WebKit simulation at 1376 × 1032 in light mode produced 17 frames over 1,399 ms with a 147 ms 95th percentile interval. The deterministic 16/50 ms test measures motion interpolation. It does not guarantee that a device can sustain the requested frame rate.

Installed Chrome recorded 36 new idle frames in 1.5 seconds at the [live hero](https://sumip1.is-a.dev/#top). Screenshots confirmed that the head slipped behind SUMIP and the resting pose returned at the top. Chromium, Firefox and WebKit each passed 15 exits with replay, the wheel check and controlled timing. The wheel check compensates for document scroll while checking the camera and title coordinates. The initial return fade blocked clicks at the bottom of the coil by changing the stacking order. Restricting the fade to the painted artwork fixed this in all three engines.

Chromium also passed an early swipe with the motion request held back, rapid reversal, double tap, rotation, graphics context recovery and opening the carousel during the exit. With WebGL disabled or the motion request blocked, screenshots verified the fallback moved, disappeared and replayed. Normal WebGL visits skipped the fallback clips.

Both domains served matching HTML and 26 public assets. Each passed 19 immutable asset rules, HTML revalidation, the SPA fallback, CV and all six project covers. The 11 regular project and viper assets accounted for 1,963,244 source bytes on the cold visit and zero network bytes on repeat. The Kathmandu edge did not report cache hits or age.

## Earlier production release via GitHub

Cloudflare Pages built [commit 1fb5064](https://github.com/zer0vox/portfolio-minima/commit/1fb5064eb27918d4aa5cfa2ba210df7970c8baa3) as [deployment 8fcfa534](https://8fcfa534.portfolio-minima.pages.dev/). The GitHub tree hash matched the local tree. The first automatic build tried to publish the repository root, including the 25.6 MiB source GLB, and failed. The previous release stayed available. The following settings fixed the build and are saved in the existing Pages project.

| Setting | Value |
| --- | --- |
| Repository | `zer0vox/portfolio-minima` |
| Production branch | `main`, automatic deployments enabled |
| Root directory | Repository root |
| Build command | `npm run build` |
| Output directory | `dist` |

The GitHub check passed after retrying the commit. A clean install and build from the staged source produced the same 26 files as the working directory. Each production domain served the same HTML and 24 public assets byte for byte. The remaining file, `_headers`, is Cloudflare configuration. The home page references `index-BdpT2M4J.js` and `index-T1fcYdgA.css`.

Both hosts passed all 17 immutable cache checks and 17 conditional requests each. Chromium fetched the 11 snake and project assets once per host and transferred zero bytes for them on the next visit. Reduced motion skipped the scene. Responses came through Kathmandu with no `CF-Cache-Status` or `Age` header, so there is no per-request proof of an edge hit.

On the custom domain, Chromium, Firefox and WebKit each passed 15 live exits with replay and one controlled pacing test. All 28 full-resolution WebKit captures matched the pre-deployment reference across 122,372,096 pixels. The canvas, name, viewport scale and scroll position had zero drift in both tablet sizes and themes.

All 1,374 layout checks and 210 shader poses passed, as did rotation, double taps, swipe cancellation, context recovery, carousel access and missing-file fallback. Chromium closed during the first frame capture. Separate sessions completed the remaining sizes. Across all 188 frames the solid pixels of SUMIP were unchanged and the snake stayed inside the frame.

With persistent profiles, Chromium reported all 17 assets and zero bytes transferred on each of two return visits. Firefox and WebKit reported zero bytes for the six and 15 entries they recorded respectively. The totals exclude assets those browsers omitted from Resource Timing.

| Light-mode viewport | Engine | Draws | Duration | p95 draw gap |
| --- | --- | ---: | ---: | ---: |
| 1024 × 1366 | Chromium | 70 | 1150 ms | 17 ms |
| 1024 × 1366 | Firefox | 70 | 1146 ms | 19 ms |
| 1024 × 1366 | WebKit | 22 | 1196 ms | 71 ms |
| 1024 × 1366 replay | WebKit | 22 | 1180 ms | 64 ms |
| 1366 × 1024 | WebKit | 27 | 1182 ms | 51 ms |

These measurements are from Windows with touch emulation. They confirm the interaction and fixed framing. The longer WebKit intervals remain visible in this environment. Physical iPad Safari is still untested.

To verify future releases, compare the production deployment's source commit with GitHub `main`, then use the live commands below with a matching local build. When only documentation changes, the commit can change without changing any of the website filenames.

## Earlier direct upload 62b4d094

Wrangler confirmed [62b4d094](https://62b4d094.portfolio-minima.pages.dev/) as the production deployment on branch `main`, replacing `d90fe2c1`. Both [sumip1.is-a.dev](https://sumip1.is-a.dev/) and [portfolio-minima.pages.dev](https://portfolio-minima.pages.dev/) switched from the earlier `index-D59bWED2.js` to `index-soy-iv9d.js`.

| Production check | Custom domain | Pages domain |
| --- | ---: | ---: |
| Fingerprinted assets identical to the build | 17/17 | 17/17 |
| One-year immutable browser policy | 17/17 | 17/17 |
| Conditional requests returning 304 | 17/17 | 17/17 |
| Snake and cover downloads on first visit | 11 | 11 |
| Snake and cover downloads on repeat visit | 0 | 0 |

Chromium visited the homepage and opened each of the six projects twice per domain. It fetched 1,963,244 source bytes of snake and cover data on the first visit and reused all 11 files on the next visit. This excludes HTML and other resources. Reduced motion skipped the 3D scene. The production HTML returned `Cache-Control: no-cache` and a fresh 200 with no ETag. The CV and SPA fallback stayed outside the immutable rules.

A separate three-visit test used fresh persistent browser profiles on the custom domain. Chromium reported all 17 assets and zero network bytes for them on both return visits. Firefox reported six and WebKit reported 15 on each return visit, all with zero transfer size. Entries absent from Resource Timing were excluded from those counts. The hero and all carousel images loaded on each visit.

In a temporary WebKit context, two binary files transferred again (453,048 source bytes). In the persistent WebKit profile the same two files showed zero transfer size on both return visits and retained their original response dates and Cloudflare ray IDs. Browser cache availability depends on the browsing session.

Cloudflare served all 34 asset responses through the Kathmandu location (`KTM` in `CF-Ray`). Pages automatically applies [tiered caching](https://developers.cloudflare.com/pages/configuration/serving-pages/#caching-and-performance). Repeat requests did not include [cache status or age](https://developers.cloudflare.com/cache/concepts/cache-responses/). A specific edge hit cannot be confirmed. An ETag match confirms validation of a cached copy, and the browser test measures client-side reuse.

### Live rendering and interaction

On the custom domain, Chromium, WebKit and Firefox each passed 15 exits, the controlled timing test and 458 layout sizes. All 28 WebKit screenshots from production matched the local Pages captures exactly across 122,372,096 pixels. All 188 controlled Chromium frames kept the solid pixels of SUMIP unchanged and showed no edge leakage. Rotation, double tap, swipe cancellation, context recovery, carousel access and the missing motion file fallback passed. The shader check verified 4,002,810 transformed vertices across 210 poses.

Large tablet frame pacing remains a limitation of the Windows WebKit run. The two 1024 × 1366 light runs took 1315 and 1342 ms, with p95 gaps of 155 and 139 ms. The 1366 × 1024 light run took 1167 ms with a p95 gap of 62 ms. These checks establish that the interaction works and the camera stays fixed. They do not establish smooth playback on physical iPad hardware.

To check a deployed build, set `$env:QA_ORIGIN` to its HTTPS origin in PowerShell before running the commands below. The asset check expects a matching local `dist` directory. For the local tests, clear the variable or use another terminal.

```powershell
$env:QA_ORIGIN = "https://sumip1.is-a.dev"
npm.cmd run qa:assets
npm.cmd run qa:viper -- webkit

# With Pages running on port 8788 or QA_ORIGIN set to the deployment
node scripts/check-viper-input.mjs
npm.cmd run qa:assets
npm.cmd run qa:viper -- chromium
npm.cmd run qa:viper -- firefox
```

## Cloudflare Pages and browser caching

The build uses the [Pages CDN defaults](https://developers.cloudflare.com/pages/configuration/serving-pages/#caching-and-performance) and generates [browser cache headers](https://developers.cloudflare.com/pages/configuration/headers/) from Vite's client manifest. Only fingerprinted files get a one-year immutable lifetime. HTML revalidates so an updated page can point to new filenames. Public files such as the CV keep Pages' normal revalidation behavior. The SPA uses Pages' built-in fallback.

Source images, fonts and model data live in `src/assets/`. Replace the source file and rebuild to publish a different URL. The prerendered HTML, preloads and hydrated page share the same URLs. The project grid loads images lazily and the carousel uses those same files. The motion and texture files stay behind the WebGL and motion preference checks.

To test the generated headers, start the local Pages runtime in one terminal and run the cache check in another. The ordinary Vite preview does not process Pages headers.

```powershell
npm.cmd run build
npx.cmd wrangler pages dev dist --ip 127.0.0.1 --port 8788
```

```powershell
npm.cmd run qa:assets
```

The test uses an actual browser cache with no request interception. It checks the files byte for byte, validates HTML revalidation and navigates the carousel on both the initial and repeat visit. Local results cannot confirm a production edge cache hit.

Wrangler 4.162.0 accepted 18 rules for the homepage and 17 fingerprinted files. The HTML returned 304 with a matching ETag. All 14 source image, binary and font files retained their original SHA-256 hashes and matched the served files byte for byte.

| Local Chromium test | Initial visit | Repeat visit |
| --- | ---: | ---: |
| Snake and project files transferred | 11 | 0 |
| Source bytes represented by those transfers | 1,963,244 | 0 |

The visits included all six projects and the animated hero. Reduced motion fetched the poster and skipped the 3D scene. The 45 live browser cases and three controlled pacing tests passed again. All 28 full-resolution WebKit captures from the Pages runtime matched the pre-cache build pixel for pixel. The earlier WebKit timing limitation remains. In this run the two 1024 × 1366 light exits had p95 gaps of 88 and 95 ms. The 1366 × 1024 light exit had a 368 ms gap at p95. Caching changes the load path and cannot resolve a stall after the assets are already resident.

## Large tablets in light mode

The renderer prepares the cast shadow before drawing the snake. It keeps the multisampled scene in the same framebuffer until the final composite. The silhouette pass skips both scale textures and the lighting calculations. The two blur targets now store a single channel each and stay attached to their framebuffers. The visible image retains its 2× resolution, original material, antialiasing and fixed camera.

The animation smooths uneven updates to the pose clock. On a steady display the full 1.15-second trajectory is unchanged. After an irregular callback the displayed pose can lead or lag the animation clock by up to one 60 Hz interval. The existing 80 ms limit per update protects against large jumps after a long stall. Sustained stalls can therefore extend the wall-clock duration.

The [20 paired light-mode runs](webkit-light-pacing.csv) used the previous and revised production modules in Playwright WebKit on Windows. Each pair reused the same page, canvas, assets and 2× touch configuration. The renderer was remounted for every exit. Run order alternated. These are medians of five runs per version. No screenshots or synthetic clock were used for these timings.

| Viewport | Draws before → after | Duration | Median draw gap | p95 draw gap | p95 change in pose step |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1024 × 1366 | 21 → 22 | 1172 → 1170 ms | 59 → 53 ms | 80 → 69 ms | 14 → 6.5 ms |
| 1366 × 1024 | 28 → 28 | 1188 → 1185 ms | 42 → 41 ms | 63 → 60 ms | 12 → 10.9 ms |

Draw gaps are measured between main WebGL draws. A pose step measures how far the animation advances in milliseconds of its timeline. The last column measures the absolute difference between consecutive steps, excluding the partial final step. A smaller number means more consistent travel per update. A stalled browser can still report a low step change when several steps reach the 80 ms limit.

The busiest updated runs had gaps of 229 ms in portrait and 184 ms in landscape. The medians improved, but these results cannot establish steady 60 fps or predict the refresh rate on an iPad.

For the visual comparison, WebKit captured the resting pose and six points in the exit at 768 × 1024 and 1024 × 1366 in both themes. All 28 screenshots matched the prior renderer exactly across 122,372,096 RGB pixels. The light-mode drawing buffer stayed at 2016 × 1230 on the larger layout. The projection remained 2170 × 1628. All four edges were clear over 280 separate WebGL readbacks.

## What changed for high-density screens

The renderer keeps the full camera projection and stops drawing unused transparent margins around it. On hardware-accelerated 2× screens with an artwork width of up to 1120 CSS pixels, each output pixel now corresponds to a screen pixel. One half-pixel in the displayed canvas height was enough to trigger expensive resampling in WebKit. The transparent bottom margin absorbs that rounding. The model, texture maps, lighting on the scales, 65 poses and 1.15-second timeline are unchanged.

In light mode the GPU blurs a small mask of the moving silhouette and draws it eight CSS pixels below the snake. Only the soft shadow uses a smaller texture. The main model keeps full resolution, antialiasing and anisotropic texture filtering. The CSS shadow remains available for the poster and as a fallback.

## Earlier WebKit comparison before the pacing follow-up

These are browser draw counts for one complete exit, including the first pose. A draw count is not a measurement of physical display refresh. Playwright ran WebKit 27.2 on Windows at 2× pixel density with touch emulation. For each pair, the original renderer and the updated production renderer ran against the same local website, assets and device settings. Each value is the median of three runs. The table uses a separate timing run with no other QA suites running.

| Viewport | Theme | Frames before | Frames after | Duration before | Duration after | p95 frame interval after |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| 768 × 1024 | Dark | 17 | 44 | 1181 ms | 1172 ms | 32 ms |
| 768 × 1024 | Light | 16 | 31 | 2134 ms | 1186 ms | 67 ms |
| 1024 × 1366 | Dark | 16 | 35 | 1737 ms | 1164 ms | 46 ms |
| 1024 × 1366 | Light | 16 | 20 | 4533 ms | 1197 ms | 80 ms |

[Timing data for the 24 comparison runs](webkit-timings.csv) includes the actual buffer dimensions. On the 768 × 1024 layout the camera now projects onto 1628 × 1221 pixels. Its visible drawing buffer is 1446 × 844 in dark mode, with more room in light mode for the shadow. The original camera projected onto 1440 × 1080 pixels, including its empty margins.

In a separate set of runs under varying system load, the original and updated frame counts at 768 × 1024 were 16 and 46 in dark mode, and 16 and 25 in light mode. The measured gain varies with load. Long frame intervals still occurred, especially in light mode on the largest portrait viewport.

## Other checks

- All 45 live browser cases passed across Chromium 156, Firefox 157 and WebKit 27.2. Each engine ran three desktop inputs, six portrait or landscape touch inputs and six further taps in light mode. The light cases included 1024 × 1366 and 1032 × 1376 in both orientations and a second tap after returning to the hero without resizing. The suite checks the original 4∶3 camera, 2× pixel density on the accelerated tablet path, stable framing, keyboard focus, replay and reduced motion.
- In a separate test on a freshly loaded page, each browser received alternating 16 and 50 ms callbacks at 1024 × 1366. The largest change between successive pose steps was 15.2 ms through the body of the animation, down from the input variation of 34 ms. The check excludes the initial interval and the partial last step. Each run finished at 1150 ms with no reversals and no more than 16.67 ms of deviation from the clock.
- The layout sweep passed at 458 viewport combinations in each engine. It covered viewport widths from 280 to 3840 CSS pixels, the 576px breakpoint, controls, artwork clearance and text bounds.
- Seven tablet sizes ran in both themes in WebKit. All 14 runs measured zero change in the canvas, drawing buffer, title, page scroll and visual viewport scale during the exit. The tablet rotated mid-exit without a reversal or restart. Switching themes, toggling reduced motion and replaying also passed.
- The four edges of the WebKit drawing buffer stayed transparent across 280 sampled frames. The checks covered 768 × 1024 and 1024 × 1366 in both themes. They detected no clipped scales, tail or shadow and no WebGL errors.
- A separate Chromium shader check measured 4,002,810 transformed vertices across 210 poses and three starting gazes. Projection stayed fixed. The largest variation in 482,160 sampled 3D diameters stayed below 0.004%.
- All 188 controlled Chromium screenshots preserved the solid pixels of SUMIP. At desktop, portrait phone and landscape phone sizes the snake disappeared behind the name and cleared the frame. The screenshot clock was independent of the timing runs.
- Chromium touch and interruption checks covered scrolling from the snake, double taps, rotation, context loss and recovery, carousel access during the exit and a missing motion file.

## Remaining device check

On a physical iPad, compare Safari in both orientations and both themes. Check the initial tap and the next exit after leaving the hero and returning. Pay particular attention to the last bend in the tail on a large portrait iPad. No physical iPad or connected iOS device lab was available in this workspace.

## Repeat the regression suite

From the repository root, with project dependencies installed, run the following commands. Playwright is a development dependency. Each test starts a temporary local preview of the built site and closes it afterward.

```powershell
npx.cmd playwright install chromium firefox webkit
npm.cmd run build
npm.cmd run qa:viper
npm.cmd run qa:viper -- firefox
npm.cmd run qa:viper -- webkit
```

The suite prints frame counts, duration and the 95th percentile of frame intervals. It checks geometry and interaction separately from timing, which varies with hardware and load. The paired renderer comparison, extended layout sweep, shader measurements, screenshot analysis and gesture stress tests were separate checks for this review.
