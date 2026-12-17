import surfaceUrl from "../assets/viper-surface.bin?url";
import motionUrl from "../assets/viper-motion.bin?url";
import scalesUrl from "../assets/viper-scales.webp";
import dorsalUrl from "../assets/viper-dorsal.webp";

// The mesh has 289 body rings and 25 per horn and eye. Each ring includes
// the duplicate vertex at the atlas seam. See models/build_viper.py.
const columns = 49;
const rings = 289;
const rows = rings + 4 * 25;
const rigRows = 65 * 2; // center with shadow, then quaternion for each pose

export type ViperAssets = {
  surface: Int16Array;
  motion: Uint16Array;
  scales: HTMLImageElement;
  dorsal: HTMLImageElement;
};

export async function loadViper(signal: AbortSignal): Promise<ViperAssets> {
  async function binary(url: string, cells: number) {
    const response = await fetch(url, { signal });
    if (!response.ok) throw new Error("Could not load " + url);
    const buffer = await response.arrayBuffer();
    if (buffer.byteLength !== cells * 8) throw new Error("Unexpected dimensions for " + url);
    return buffer;
  }

  async function texture(url: string, height: number) {
    const image = new Image();
    image.src = url;
    await image.decode();
    if (image.naturalWidth !== 3072 || image.naturalHeight !== height) {
      throw new Error("Unexpected dimensions for " + url);
    }
    return image;
  }

  const [geometry, poses, scales, dorsal] = await Promise.all([
    binary(surfaceUrl, columns * rows),
    binary(motionUrl, rings * rigRows),
    texture(scalesUrl, 1024),
    texture(dorsalUrl, 192),
  ]);
  return { surface: new Int16Array(geometry), motion: new Uint16Array(poses), scales, dorsal };
}

const strip = (columns - 1) * 6;
const bodyIndices = (rings - 1) * strip;
const totalIndices = (rows - 5) * strip;

// At pose 26 the eyes and horns are fully below the zero-alpha plane.
// The baked motion then clears at least 360 rings per unit of progress
// from t=.4. Round down so the boundary strip always stays in the draw.
export function visibleSkin(progress: number) {
  if (progress < 26 / 64) return { count: totalIndices, offset: 0 };
  const first = Math.floor((progress - .4) * 360) * strip;
  return { count: bodyIndices - first, offset: first * Uint16Array.BYTES_PER_ELEMENT };
}

// Disjoint index ranges prevent strips connecting the eyes to the horns.
export function skinIndices() {
  const indices = new Uint16Array(totalIndices);
  let index = 0;
  for (let row = 0; row < rows - 1; row++) {
    if (row >= rings - 1 && (row - rings + 1) % 25 === 0) continue;
    for (let col = 0; col < columns - 1; col++) {
      const a = row * columns + col;
      const b = a + columns;
      indices[index++] = a;
      indices[index++] = b;
      indices[index++] = a + 1;
      indices[index++] = a + 1;
      indices[index++] = b;
      indices[index++] = b + 1;
    }
  }
  return indices;
}

export function bindViper(gl: WebGL2RenderingContext, program: WebGLProgram, assets: ViperAssets, anisotropic: boolean) {
  const textures = Array.from({ length: 4 }, () => gl.createTexture());
  const dispose = () => textures.forEach(texture => gl.deleteTexture(texture));
  if (textures.some(texture => !texture)) {
    dispose();
    return;
  }

  const target = gl.TEXTURE_2D;
  function bind(unit: number, name: string, filter: number) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(target, textures[unit]);
    gl.texParameteri(target, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(target, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, filter === gl.NEAREST ? gl.NEAREST : gl.LINEAR);
    gl.uniform1i(gl.getUniformLocation(program, name), unit);
  }

  bind(0, "geometry", gl.NEAREST);
  gl.texImage2D(target, 0, gl.RGBA16I, columns, rows, 0, gl.RGBA_INTEGER, gl.SHORT, assets.surface);
  bind(2, "rig", gl.NEAREST);
  gl.texImage2D(target, 0, gl.RGBA16F, rings, rigRows, 0, gl.RGBA, gl.HALF_FLOAT, assets.motion);

  const ext = anisotropic && gl.getExtension("EXT_texture_filter_anisotropic");
  function upload(unit: number, name: string, image: HTMLImageElement) {
    bind(unit, name, gl.LINEAR_MIPMAP_LINEAR);
    gl.texImage2D(target, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.generateMipmap(target);
    if (ext) {
      const maximum = gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT);
      gl.texParameterf(target, ext.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, maximum));
    }
  }
  upload(1, "atlas", assets.scales);
  upload(3, "scalesOverhead", assets.dorsal);
  return dispose;
}
