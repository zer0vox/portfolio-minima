import { fragment, vertex } from "./viperShaders";
import { bindViper, skinIndices, visibleSkin, type ViperAssets } from "./viper";
import { createShadow } from "./viperShadow";
export { loadViper } from "./viper";

export const exitDuration = 1150;
export const restDuration = 6000;

// The existing neck rig pivots around the chest. A slow scan and two
// smaller breaths meet the neutral pose exactly at the end of the cycle.
export function restPose(ms: number) {
  const phase = ms * (2 * Math.PI / restDuration);
  return [
    .06 * Math.sin(phase) + .012 * Math.sin(phase * 2),
    -.03 * Math.sin(phase * 2) - .008 * (1 - Math.cos(phase)),
  ] as const;
}

function link(gl: WebGL2RenderingContext, vs: string, fs: string) {
  const program = gl.createProgram();
  if (!program) return;
  for (const [type, source] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
    const shader = gl.createShader(type);
    if (!shader) {
      gl.deleteProgram(program);
      return;
    }
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return;
  }
  return program;
}

export function createRenderer(gl: WebGL2RenderingContext, assets: ViperAssets) {
  const program = link(gl, vertex, fragment);
  if (!program) return;
  gl.useProgram(program);
  // Software rasterizers spend most of the exit shading the two scale
  // textures. Choose the pixel budget once, before showing the first pose.
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  const software = info && /SwiftShader|llvmpipe|softpipe|Microsoft Basic Render Driver/i.test(
    gl.getParameter(info.UNMASKED_RENDERER_WEBGL),
  );
  const releaseTextures = bindViper(gl, program, assets, !software);
  const skin = gl.createBuffer();
  if (!skin || !releaseTextures) {
    gl.deleteBuffer(skin);
    releaseTextures?.();
    gl.useProgram(null);
    gl.deleteProgram(program);
    return;
  }
  const indices = skinIndices();
  gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.CULL_FACE);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, skin);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
  const glance = gl.getUniformLocation(program, "glance");
  const progress = gl.getUniformLocation(program, "progress");
  const silhouette = gl.getUniformLocation(program, "silhouette");
  const canvas = gl.canvas as HTMLCanvasElement;
  const transient = [gl.DEPTH];
  let shadow: ReturnType<typeof createShadow>;
  let left = 0, bottom = 0, width = 0, height = 0;

  function releaseShadow() {
    shadow?.dispose();
    shadow = undefined;
    delete canvas.dataset.shadow;
  }

  return {
    resize(cssWidth: number) {
      const dense = !software && devicePixelRatio === 2 && cssWidth <= 1120;
      width = dense ? cssWidth * 2 : Math.min(software ? 576 : 1440,
        Math.round(cssWidth * Math.min(2, devicePixelRatio)));
      height = Math.round(width * .75);
      // Preserve the original light-space projection for the blur kernel.
      const pad = document.documentElement.classList.contains("dark") ? 0 : 22;
      const inset = (size: number, fraction: number, extra = 0) =>
        dense ? Math.max(0, Math.floor(size * fraction / 2) - pad - extra) * 2 : 0;
      left = inset(width, .066);
      bottom = inset(height, .155, pad ? 8 : 0);
      if (dense) bottom += height % 2;
      const right = inset(width, .047);
      const top = inset(height, .154);
      const maskWidth = width - left - right;
      const maskHeight = height - top - bottom;

      // Exclude only permanently transparent top/right margins. Keeping
      // the lower-left raster origin fixed preserves MSAA sample positions.
      const large = dense && cssWidth >= 860;
      const trimRight = large ? (pad ? 20 : 10) : 0;
      const trimTop = large ? (pad ? 26 : 6) : 0;
      const w = maskWidth - trimRight;
      const h = maskHeight - trimTop;
      canvas.style.width = dense ? w / 2 + "px" : "";
      canvas.style.height = dense ? h / 2 + "px" : "";
      canvas.style.left = dense ? left / 2 + "px" : "";
      canvas.style.top = dense ? (top + trimTop) / 2 + "px" : "";
      if (canvas.width !== w) canvas.width = w;
      if (canvas.height !== h) canvas.height = h;
      if (dense && pad) {
        shadow ??= createShadow(gl, link);
        if (shadow?.resize(maskWidth, maskHeight)) canvas.dataset.shadow = "true";
        else releaseShadow();
      } else releaseShadow();
    },
    draw(x: number, y: number, amount: number) {
      const { count, offset } = visibleSkin(amount);
      gl.uniform2f(glance, x, y);
      gl.uniform1f(progress, amount);
      // Finish all offscreen passes first. Switching render targets between
      // the skin and shadow can force a Retina-sized tile store and reload.
      if (shadow) {
        gl.uniform1i(silhouette, 1);
        shadow.prepare(program, count, offset, left, bottom, width, height);
        gl.uniform1i(silhouette, 0);
      }
      gl.viewport(-left, -bottom, width, height);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, offset);
      shadow?.composite(program, amount);
      // A tile-based GPU can discard depth before resolving the color.
      gl.invalidateFramebuffer(gl.FRAMEBUFFER, transient);
    },
    dispose() {
      releaseShadow();
      gl.deleteBuffer(skin);
      releaseTextures();
      gl.useProgram(null);
      gl.deleteProgram(program);
    },
  };
}

export function mountViper(
  canvas: HTMLCanvasElement, gl: WebGL2RenderingContext, assets: ViperAssets,
  complete: () => void, fallback: () => void,
) {
  const hero = canvas.closest("section")!;
  const frameBox = canvas.parentElement!;
  let renderer = createRenderer(gl, assets);
  if (!renderer) return;

  const events = new AbortController();
  const { signal } = events;
  let raf = 0;
  let previous = 0;
  let visible = false;
  let dirty = true;
  let x = 0, y = 0, targetX = 0, targetY = 0;
  let dwell = 0;
  let tracking = false;
  let departing = false;
  let elapsed = 0;
  let interval = 0;
  let lastGap = 0;
  let poseTime = 0;
  let idleTime = 0;
  let lastIdleTick = -1;
  let glanceX = 0, glanceY = 0;

  const schedule = () => {
    if (visible && !document.hidden && renderer && !raf && poseTime < exitDuration) {
      raf = requestAnimationFrame(frame);
    }
  };

  function frame(now: number) {
    raf = 0;
    if (!visible || document.hidden || !renderer) return;
    const dt = previous ? Math.min(now - previous, 80) : 0;
    previous = now;
    if (!departing) {
      idleTime += dt;
      // Cap the quiet pose at 24 draws/s, even on high-refresh displays.
      // Pointer movement, resize and the exit still get every display tick.
      const tick = Math.floor(idleTime * .024);
      if (!dirty && tick === lastIdleTick && x === targetX && y === targetY) return schedule();
      lastIdleTick = tick;
    }
    const resized = dirty;
    if (dirty) {
      const width = frameBox.clientWidth;
      if (!width) return;
      renderer.resize(width);
      if (departing && width >= 860 && devicePixelRatio === 2) canvas.dataset.slithering = "true";
      dirty = false;
    }
    if (departing) {
      // Pose zero is already on screen. Let the browser present the scroll
      // without resolving and copying an identical multisampled frame.
      if (!dt && !resized && !poseTime && canvas.dataset.ready) return schedule();
      // A late paint followed by an early one should not throw the head
      // forward then stall it. Smooth the step, never the camera or mesh.
      // Keep phase error within one 60 Hz tick, narrowing the allowance
      // to zero at the end. A steady cadence tracks elapsed exactly.
      if (dt > 0) {
        elapsed = Math.min(exitDuration, elapsed + dt);
        if (exitDuration - elapsed < .1) elapsed = exitDuration;
        // Pair a late callback with the early callback next to it before
        // estimating cadence. This cancels alternating delays on WebKit.
        if (lastGap) {
          const pair = (dt + lastGap) * .5;
          interval = interval ? interval + (pair - interval) / 3 : pair;
        }
        lastGap = dt;
        const allowance = Math.min(1000 / 60, (exitDuration - elapsed) / 2);
        const error = (poseTime + (interval || dt) - elapsed) * .94;
        const target = elapsed + Math.max(-allowance, Math.min(allowance, error));
        const step = Math.max(Math.min(dt, 1), Math.min(80, target - poseTime));
        poseTime = Math.min(exitDuration, poseTime + step);
      }
    } else {
      const follow = 1 - Math.exp(-dt / 105);
      x += (targetX - x) * follow;
      y += (targetY - y) * follow;
      if (Math.abs(targetX - x) < .0005) x = targetX;
      if (Math.abs(targetY - y) < .0005) y = targetY;
      const [yaw, pitch] = restPose(idleTime);
      const weight = 1 - .85 * Math.min(1, Math.abs(x) / .13);
      glanceX = x + yaw * weight;
      glanceY = y + pitch * (.55 + .45 * weight);
    }
    // Preserve the last displayed head angle on the first exit frame.
    // The shader eases the neck back onto the baked spine as it departs.
    renderer.draw(glanceX, glanceY, poseTime / exitDuration);
    if (!canvas.dataset.ready) {
      if (gl.getError() !== gl.NO_ERROR) return fallback();
      canvas.dataset.ready = "true";
    }
    if (poseTime === exitDuration) {
      delete canvas.dataset.slithering;
      complete();
    }
    else schedule();
  }

  function relax() {
    clearTimeout(dwell);
    dwell = 0;
    tracking = false;
    targetX = targetY = 0;
  }

  let aimX = 0, aimY = 0;
  function followPointer() {
    tracking = true;
    dwell = 0;
    targetX = aimX;
    targetY = aimY;
  }

  function look(event: PointerEvent) {
    if (departing || !visible || event.pointerType === "touch") return;
    const box = frameBox.getBoundingClientRect();
    const dx = (event.clientX - box.left) / box.width - .55;
    const dy = (event.clientY - box.top) / box.height - .425;
    if (Math.abs(dx) > .67 || Math.abs(dy) > .43) return relax();

    // Idle frames must not reveal the new target until the dwell completes.
    aimX = .21 * Math.tanh(dx * 3.6);
    aimY = -.035 + .055 * Math.tanh(dy * 5);
    if (tracking) followPointer();
    else if (!dwell) dwell = window.setTimeout(followPointer, 140);
  }

  function pause() {
    cancelAnimationFrame(raf);
    raf = previous = 0;
    relax();
  }

  function reset() {
    pause();
    delete canvas.dataset.slithering;
    x = y = glanceX = glanceY = idleTime = elapsed = poseTime = interval = lastGap = 0;
    lastIdleTick = -1;
    departing = false;
    if (!visible) delete canvas.dataset.ready;
    schedule();
  }

  const invalidate = () => {
    dirty = true;
    schedule();
  };
  const resize = new ResizeObserver(invalidate);
  // A window resize can precede ResizeObserver delivery by a frame.
  window.addEventListener("resize", invalidate, { signal });
  const theme = new MutationObserver(invalidate);
  theme.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  hero.addEventListener("pointermove", look, { signal, passive: true });
  hero.addEventListener("pointerleave", relax, { signal });
  window.addEventListener("blur", relax, { signal });
  document.addEventListener("visibilitychange", () => document.hidden ? pause() : schedule(), { signal });
  canvas.addEventListener("webglcontextlost", event => {
    event.preventDefault();
    renderer = undefined;
    pause();
    delete canvas.dataset.slithering;
    delete canvas.dataset.ready;
  }, { signal });
  canvas.addEventListener("webglcontextrestored", () => {
    renderer = createRenderer(gl, assets);
    if (!renderer) return fallback();
    dirty = true;
    schedule();
  }, { signal });
  resize.observe(frameBox);

  return {
    show(value: boolean) {
      visible = value;
      if (visible) schedule();
      else reset();
    },
    play() {
      pause();
      departing = true;
      if (devicePixelRatio === 2 && frameBox.clientWidth >= 860) canvas.dataset.slithering = "true";
      schedule();
    },
    reset,
    dispose() {
      events.abort();
      resize.disconnect();
      theme.disconnect();
      visible = false;
      pause();
      delete canvas.dataset.slithering;
      delete canvas.dataset.ready;
      renderer?.dispose();
      canvas.style.width = canvas.style.height = canvas.style.left = canvas.style.top = "";
      delete canvas.dataset.shadow;
      renderer = undefined;
    },
  };
}
