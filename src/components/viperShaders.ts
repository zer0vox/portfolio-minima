// One indexed draw of the original metal sculpture. The camera never moves.
export const vertex = `#version 300 es
precision highp float;
uniform highp isampler2D geometry;
uniform highp sampler2D rig;
uniform float progress;
uniform vec2 glance;
out vec2 uv;
out vec3 normal;
out vec3 position;
out float shade;
out float head;
out vec2 silverUV;

vec4 samplePose(int joint, int bank) {
  float frame = progress * 64.;
  int tick = int(frame);
  float f = fract(frame);
  vec4 a = texelFetch(rig, ivec2(joint, bank + max(tick-1, 0)), 0);
  vec4 b = texelFetch(rig, ivec2(joint, bank + tick), 0);
  vec4 c = texelFetch(rig, ivec2(joint, bank + min(tick+1, 64)), 0);
  vec4 d = texelFetch(rig, ivec2(joint, bank + min(tick+2, 64)), 0);
  return b + .5*f*(c-a + f*(2.*a-5.*b+4.*c-d + f*(3.*(b-c)+d-a)));
}

vec3 rotate(vec4 q, vec3 p) {
  return p + 2. * cross(q.xyz, cross(q.xyz, p) + q.w*p);
}

mat2 turn(float a) {
  float c = cos(a), s = sin(a);
  return mat2(c, s, -s, c);
}

void main() {
  int col = gl_VertexID % 49;
  int row = gl_VertexID / 49;
  bool detail = row >= 289;
  float ring = float(col) / 48.;
  int joint = detail || row <= 20 ? 14 : row;
  ivec4 data = texelFetch(geometry, ivec2(col, row), 0);
  vec3 raw = vec3(data.xyz)/32. - vec3(0., 0., 65.);
  vec2 oct = vec2(data.w & 255, (data.w >> 8) & 255) / 127.5 - 1.;
  vec3 n = vec3(oct, 1. - abs(oct.x) - abs(oct.y));
  if (n.z < 0.) n.xy = (1. - abs(n.yx)) * sign(n.xy);

  if (detail) {
    int part = (row - 289) / 25;
    float along = float((row - 289) % 25) / 24.;
    uv = (vec2(float(part) * 256. + 4., 772.) + 248. * vec2(along, ring)) / vec2(3072., 1024.);
  } else {
    float along = float(row) * .5;
    float u = along <= 16. ? along / 80. : .2 + (along - 16.) / 160.;
    uv = vec2(clamp(u, .0002, .9998), clamp(.75 * ring, .0006, .7494));
  }

  vec4 rest = texelFetch(rig, ivec2(joint, 0), 0);
  vec4 center = samplePose(joint, 0);
  vec4 rotation = normalize(samplePose(joint, 65));
  position = center.xyz + rotate(rotation, raw - rest.xyz);
  normal = rotate(rotation, normalize(n));
  shade = center.w;
  head = 1. - smoothstep(19., 34., float(joint));

  // Pivot the skull above the chest and let the turn die away in the neck.
  float influence = 1. - smoothstep(22., 45., float(joint));
  vec2 angle = glance * influence * (1. - smoothstep(0., .22, progress));
  vec3 pivot = vec3(12., 127., 181.);
  position -= pivot;
  position.xz = turn(-angle.x) * position.xz;
  position.yz = turn(angle.y) * position.yz;
  normal.xz = turn(-angle.x) * normal.xz;
  normal.yz = turn(angle.y) * normal.yz;
  position += pivot;
  // Repeat the dorsal scale strip around the moving body. Keep it anchored
  // in the skin's coordinates so the scales follow the bend.
  silverUV = vec2(.045 + float(joint) * (.935 / 288.), abs(fract(ring * 2.) - .5) * 1.81 + .05);
  gl_Position = vec4(position.xy / vec2(688., 516.), -position.z / 1800., 1.);
}`;

export const fragment = `#version 300 es
precision highp float;
uniform sampler2D atlas;
uniform float progress;
uniform vec2 glance;
in vec2 uv;
in vec3 normal;
in vec3 position;
in float shade;
in float head;
in vec2 silverUV;
uniform sampler2D scalesOverhead;
uniform bool silhouette;
out vec4 color;

void main() {
  // Both passes fade behind the lettering at the same world-space height.
  float alpha = smoothstep(-350., -267., position.y);
  if (silhouette) {
    color = vec4(alpha);
    return;
  }
  vec3 n = normalize(normal);
  vec3 scales = texture(atlas, uv, -.47).rgb;
  vec3 reflected = reflect(vec3(0., 0., -1.), n);
  float light = smoothstep(.8, .98, dot(reflected, normalize(vec3(-.54, .81, .31))));
  float rim = smoothstep(.84, .99, dot(reflected, normalize(vec3(.57, .53, .35))));
  float moving = smoothstep(.03, .41, progress);
  // Uncover the dorsal scales as the undersides roll into view.
  float strength = smoothstep(.036, .225, progress) * (1.-head);
  float lit = max(0., dot(n, normalize(vec3(-.23,.69,.82))));
  vec3 metal = texture(scalesOverhead, silverUV, -.32).rgb;
  vec3 silver = mix(scales, metal, .86) * (.63 + .53 * lit) + .125 * light + vec3(.14,.13,.10) * rim;
  silver *= (1.-.46*shade) * (.79+.23*smoothstep(-280.,180.,position.z));
  vec3 tint = mix(scales, silver, strength);
  float glint = length(glance) * (1. - smoothstep(0., .22, progress));
  tint += head * light * vec3(.31,.28,.21) * (glint + .21 * moving);
  color = vec4(tint * alpha, alpha);
}`;
