// Offline only. Requires a Playwright Chromium install and FFmpeg with
// libwebp_anim. Render the same rig through the actual fixed-camera shader.
import { execFileSync } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";
import { createServer } from "vite";

const temp = await mkdtemp(join(tmpdir(), "viper-frames-"));
const server = await createServer({ server: { host: "127.0.0.1", port: 0 }, logLevel: "error" });
let browser;
try {
  await server.listen();
  browser = await chromium.launch({ channel: "chromium" });
  const page = await browser.newPage({ reducedMotion: "reduce", deviceScaleFactor: 1 });
  await page.goto(server.resolvedUrls.local[0]);
  const durations = await page.evaluate(async () => {
    const { loadViper, createRenderer, restPose, restDuration, exitDuration } =
      await import("/src/components/viperScene.ts");
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2", { alpha: true, antialias: true });
    const assets = await loadViper(new AbortController().signal);
    const renderer = createRenderer(gl, assets);
    renderer.resize(960);
    if (canvas.width !== 960) throw Error("Use hardware WebGL for the offline render");
    window.renderFrame = (idle, t) => {
      const [x, y] = idle ? restPose(t * restDuration) : [0, 0];
      renderer.draw(x, y, idle ? 0 : t);
      return canvas.toDataURL("image/png").split(",")[1];
    };
    return { idle: restDuration, exit: exitDuration };
  });
  for (const [clip, duration] of Object.entries(durations)) {
    const idle = clip === "idle";
    const count = idle ? 96 : 35;
    for (let i = 0; i < count; i++) {
      const data = await page.evaluate(([idle, t]) => window.renderFrame(idle, t),
        [idle, i / (idle ? count : count - 1)]);
      await writeFile(join(temp, clip + i + ".png"), Buffer.from(data, "base64"));
    }
    execFileSync("ffmpeg", [
      "-loglevel", "error", "-y", "-framerate", count * 1000 + "/" + duration,
      "-i", join(temp, clip + "%d.png"), "-c:v", "libwebp_anim", "-pix_fmt", "bgra",
      "-quality", "82", "-loop", idle ? "0" : "1", "src/assets/viper-" + clip + ".webp",
    ]);
  }
} finally {
  await browser?.close();
  await server.close();
  await rm(temp, { recursive: true, force: true });
}
