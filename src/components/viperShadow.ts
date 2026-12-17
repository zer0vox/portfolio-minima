// WebKit's CSS drop-shadow can repaint the entire Retina layer. Blur just
// the silhouette in two small passes and blend it behind the original MSAA
// draw. The sculpture itself is never downsampled.
const triangle = `#version 300 es
out vec2 uv;
void main() {
  uv = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(uv * 2. - 1., 0., 1.);
}`;

const blur = `#version 300 es
precision highp float;
uniform sampler2D mask;
uniform vec3 kernel;
in vec2 uv;
out vec4 color;

void main() {
  if (kernel.z > 0.) {
    // Texture coordinates increase upward. Sample above this pixel to
    // place the cast shadow eight CSS pixels below the sculpture.
    float alpha = .18 * texture(mask, uv + vec2(0., kernel.z)).r;
    color = vec4(12./255., 12./255., 14./255., 1.) * alpha;
    return;
  }
  // A 13-tap Gaussian with paired taps combined by linear filtering.
  float a = .199676 * texture(mask, uv).r;
  for (int i = -1; i <= 1; i += 2) {
    vec2 d = float(i) * kernel.xy;
    a += .297322 * texture(mask, uv + 1.40733 * d).r;
    a += .091848 * texture(mask, uv + 3.29421 * d).r;
    a += .010992 * texture(mask, uv + 5.20181 * d).r;
  }
  color = vec4(a);
}`;

type GL = WebGL2RenderingContext;

export function createShadow(gl: GL, link: (gl: GL, vs: string, fs: string) => WebGLProgram | undefined) {
  const program = link(gl, triangle, blur);
  if (!program) return;
  const mask = gl.createTexture();
  const blurred = gl.createTexture();
  const silhouette = gl.createFramebuffer();
  const horizontal = gl.createFramebuffer();
  const dispose = () => {
    gl.deleteFramebuffer(silhouette);
    gl.deleteFramebuffer(horizontal);
    gl.deleteTexture(mask);
    gl.deleteTexture(blurred);
    gl.deleteProgram(program);
  };
  if (!mask || !blurred || !silhouette || !horizontal) {
    dispose();
    return;
  }
  const kernel = gl.getUniformLocation(program, "kernel");
  const source = gl.getUniformLocation(program, "mask");
  let w = 0, h = 0;
  let W = 0, H = 0;

  // Each texture stays attached to its own framebuffer between draws.
  // Both intermediate images need just one byte of coverage per texel.
  function allocate(target: WebGLFramebuffer, texture: WebGLTexture) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, target);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, w, h, 0, gl.RED, gl.UNSIGNED_BYTE, null);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    return gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  }

  return {
    dispose,
    resize(width: number, height: number) {
      W = width;
      H = height;
      // Two mask texels per 7 CSS pixels of blur at 2x display density.
      const cols = Math.ceil(W / 7), rows = Math.ceil(H / 7);
      if (w === cols && h === rows) return true;
      w = cols;
      h = rows;
      gl.activeTexture(gl.TEXTURE4);
      const complete = allocate(silhouette, mask) && allocate(horizontal, blurred);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      return complete;
    },
    prepare(skin: WebGLProgram, count: number, offset: number, left: number, bottom: number, width: number, height: number) {
      // Screen-space alpha depends only on y. Overlapping coils write the
      // same value at a given pixel, so the mask needs no depth attachment.
      gl.disable(gl.DEPTH_TEST);
      gl.bindFramebuffer(gl.FRAMEBUFFER, silhouette);
      gl.viewport(-Math.round(left * w / W), -Math.round(bottom * h / H),
        Math.round(width * w / W), Math.round(height * h / H));
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, offset);

      gl.useProgram(program);
      gl.uniform1i(source, 4);
      gl.bindFramebuffer(gl.FRAMEBUFFER, horizontal);
      gl.viewport(0, 0, w, h);
      gl.bindTexture(gl.TEXTURE_2D, mask);
      gl.uniform3f(kernel, 1 / w, 0, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      gl.bindFramebuffer(gl.FRAMEBUFFER, silhouette);
      gl.bindTexture(gl.TEXTURE_2D, blurred);
      gl.uniform3f(kernel, 0, 1 / h, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.bindTexture(gl.TEXTURE_2D, mask);
      gl.uniform3f(kernel, 0, 0, 16 / H);
      gl.enable(gl.DEPTH_TEST);
      gl.useProgram(skin);
    },
    composite(skin: WebGLProgram, progress: number) {
      gl.useProgram(program);
      gl.viewport(0, 0, W, H);
      // Bound the multisampled blend to the shadow, including blur falloff.
      // Scissoring leaves both render targets and the projection untouched.
      gl.enable(gl.SCISSOR_TEST);
      if (W < 1500) gl.scissor(0, 0, W, H);
      else if (progress >= .91) gl.scissor(Math.floor(W * .35), 0, Math.ceil(W * .36), H);
      else if (progress >= .8) gl.scissor(Math.floor(W * .15), 0, Math.ceil(W * .71), H);
      else if (progress >= .65) gl.scissor(0, 0, Math.ceil(W * .93), Math.ceil(H * .94));
      else if (progress < .23) gl.scissor(0, Math.floor(H * .07), W, Math.ceil(H * .86));
      else gl.scissor(0, 0, W, H);
      gl.disable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE_MINUS_DST_ALPHA, gl.ONE);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.disable(gl.SCISSOR_TEST);
      gl.disable(gl.BLEND);
      gl.enable(gl.DEPTH_TEST);
      gl.useProgram(skin);
    },
  };
}
