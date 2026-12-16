import { fragment, vertex } from "./viperShaders";
import { bindViper, skinIndices, type ViperAssets } from "./viper";
import { createShadow } from "./viperShadow";
export { loadViper } from "./viper";

const exitDuration = 1150;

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

function createRenderer(gl: WebGL2RenderingContext, assets: ViperAssets) {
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
      // Keep the full 4:3 camera viewport, including its original origin.
      // A 2x display can present the occupied rectangle pixel for pixel,
      // without resampling a full transparent layer on every WebKit paint.
      const dense = !software && devicePixelRatio === 2 && cssWidth <= 1120;
      width = dense ? cssWidth * 2 : Math.min(software ? 576 : 1440,
        Math.round(cssWidth * Math.min(2, devicePixelRatio)));
      height = Math.round(width * .75);
      // Bounds across all 65 poses including the tip of the tail.
      // Reserve three blur radii and the downward offset for the shadow.
      const pad = document.documentElement.classList.contains("dark") ? 0 : 22;
      const inset = (size: number, fraction: number, extra = 0) =>
        dense ? Math.max(0, Math.floor(size * fraction / 2) - pad - extra) * 2 : 0;
      left = inset(width, .066);
      bottom = inset(height, .155, pad ? 8 : 0);
      // Round the transparent lower margin, never the camera. Even one
      // half-CSS-pixel dimension forces a costly rescale in WebKit.
      if (dense) bottom += height % 2;
      const right = inset(width, .047);
      const top = inset(height, .154);
      const w = width - left - right;
      const h = height - top - bottom;
      canvas.style.width = dense ? w / 2 + "px" : "";
      canvas.style.height = dense ? h / 2 + "px" : "";
      canvas.style.left = dense ? left / 2 + "px" : "";
      canvas.style.top = dense ? top / 2 + "px" : "";
      if (canvas.width !== w) canvas.width = w;
      if (canvas.height !== h) canvas.height = h;
      if (dense && pad) {
        shadow ??= createShadow(gl, link);
        if (shadow?.resize(w, h)) canvas.dataset.shadow = "true";
        else releaseShadow();
      } else releaseShadow();
    },
    draw(x: number, y: number, amount: number) {
      gl.uniform2f(glance, x, y);
      gl.uniform1f(progress, amount);
      // Finish all offscreen passes first. Switching render targets between
      // the skin and shadow can force a Retina-sized tile store and reload.
      if (shadow) {
        gl.uniform1i(silhouette, 1);
        shadow.prepare(program, indices.length, left, bottom, width, height);
        gl.uniform1i(silhouette, 0);
      }
      gl.viewport(-left, -bottom, width, height);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.drawElements(gl.TRIANGLES, indices.length, gl.UNSIGNED_SHORT, 0);
      shadow?.composite(program);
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
  canvas: HTMLCanvasElement, button: HTMLButtonElement, assets: ViperAssets, fallback: () => void,
) {
  const hero = canvas.closest("section");
  const frameBox = canvas.parentElement ?? canvas;
  const gl = canvas.getContext("webgl2", { alpha: true, antialias: true, powerPreference: "low-power" });
  if (!gl || !hero) return;
  let renderer = createRenderer(gl, assets);
  if (!renderer) return;

  const events = new AbortController();
  const { signal } = events;
  let raf = 0;
  let previous = 0;
  let visible = true;
  let dirty = true;
  let x = 0, y = 0, targetX = 0, targetY = 0;
  let dwell = 0;
  let tracking = false;
  let departing = false;
  let elapsed = 0;
  let interval = 0;
  let poseTime = 0;

  const schedule = () => {
    if (visible && !document.hidden && renderer && !raf && poseTime < exitDuration) {
      raf = requestAnimationFrame(frame);
    }
  };

  function frame(now: number) {
    raf = 0;
    if (!visible || document.hidden || !renderer || !gl) return;
    if (dirty) {
      const width = frameBox.clientWidth;
      if (!width) return;
      renderer.resize(width);
      dirty = false;
    }
    const dt = previous ? Math.min(now - previous, 80) : 0;
    previous = now;
    if (departing) {
      // A late paint followed by an early one should not throw the head
      // forward then stall it. Smooth the step, never the camera or mesh.
      // Keep phase error within one 60 Hz tick, narrowing the allowance
      // to zero at the end. A steady cadence tracks elapsed exactly.
      if (dt > 0) {
        elapsed = Math.min(exitDuration, elapsed + dt);
        if (exitDuration - elapsed < .1) elapsed = exitDuration;
        interval = interval ? interval + (dt - interval) / 3 : dt;
        const allowance = Math.min(1000 / 60, (exitDuration - elapsed) / 2);
        const error = (poseTime + interval - elapsed) * .8;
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
    }
    renderer.draw(x, y, poseTime / exitDuration);
    if (!canvas.dataset.ready) {
      if (gl.getError() !== gl.NO_ERROR) return fallback();
      canvas.dataset.ready = "true";
      button.hidden = departing;
    }
    if (departing || x !== targetX || y !== targetY) schedule();
    else previous = 0;
  }

  function relax() {
    clearTimeout(dwell);
    dwell = 0;
    tracking = false;
    targetX = targetY = 0;
    if (!departing && (x || y)) schedule();
  }

  function look(event: PointerEvent) {
    if (departing || !visible || event.pointerType === "touch") return;
    const box = frameBox.getBoundingClientRect();
    const dx = (event.clientX - box.left) / box.width - .55;
    const dy = (event.clientY - box.top) / box.height - .425;
    if (Math.abs(dx) > .67 || Math.abs(dy) > .43) return relax();

    // Ignore quick passes. Only the head and the first part of the neck turn.
    targetX = .21 * Math.tanh(dx * 3.6);
    targetY = -.035 + .055 * Math.tanh(dy * 5);
    if (tracking) schedule();
    else if (!dwell) {
      dwell = window.setTimeout(() => {
        tracking = true;
        dwell = 0;
        schedule();
      }, 140);
    }
  }

  // Native buttons activate on release or with Enter/Space. Also suppress
  // synthesized clicks after a touch drag without capturing vertical panning.
  let startX = 0, startY = 0, dragged = false;
  button.addEventListener("pointerdown", event => {
    startX = event.clientX;
    startY = event.clientY;
    dragged = false;
  }, { signal });
  button.addEventListener("pointermove", event => {
    if (event.pointerType === "touch" && Math.hypot(event.clientX - startX, event.clientY - startY) > 10) {
      dragged = true;
    }
  }, { signal });
  button.addEventListener("pointercancel", () => { dragged = true; }, { signal });
  button.addEventListener("click", event => {
    if (departing || !visible || !renderer || (event.detail && dragged)) return;
    departing = true;
    relax();
    previous = 0;
    if (button.matches(":focus-visible") || event.detail === 0) {
      hero.querySelector<HTMLButtonElement>(".view-projects")?.focus({ preventScroll: true });
    }
    button.hidden = true;
    schedule();
  }, { signal });

  function pause() {
    cancelAnimationFrame(raf);
    raf = previous = 0;
    relax();
  }
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) return schedule();
    // Reset only once the entire sculpture is outside the viewport.
    pause();
    x = y = elapsed = poseTime = interval = 0;
    departing = false;
    delete canvas.dataset.ready;
    button.hidden = true;
  });
  const invalidate = () => {
    dirty = true;
    schedule();
  };
  const resize = new ResizeObserver(invalidate);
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
    delete canvas.dataset.ready;
    button.hidden = true;
  }, { signal });
  canvas.addEventListener("webglcontextrestored", () => {
    renderer = createRenderer(gl, assets);
    if (!renderer) return fallback();
    dirty = true;
    elapsed = poseTime = interval = 0;
    departing = false;
    schedule();
  }, { signal });
  observer.observe(frameBox);
  resize.observe(frameBox);
  schedule();

  return () => {
    events.abort();
    observer.disconnect();
    resize.disconnect();
    theme.disconnect();
    visible = false;
    pause();
    button.hidden = true;
    delete canvas.dataset.ready;
    renderer?.dispose();
    canvas.style.width = canvas.style.height = canvas.style.left = canvas.style.top = "";
    delete canvas.dataset.shadow;
    renderer = undefined;
  };
}
