// Ported from PRISM kit (web/core) for teach-E's Knowledge Universe. Change: uCandH[8] -> uCandH[24] (up to 24 topics).
// WebGL2 Gaussian-splat renderer. Written for PRISM; the approach (data in textures, instanced quads,
// 2D covariance by EWA projection, CPU counting sort in a worker) is the standard real-time 3DGS recipe.
import { L } from './splatbuf.js';

const VS = `#version 300 es
precision highp float; precision highp int; precision highp usampler2D;
uniform usampler2D uA, uB, uC;
uniform mat4 uView, uProj;
uniform vec2 uFocal, uViewport;
uniform float uLayer[16];
uniform vec4 uProf;            // demand drivers x profile at the current hour (already weighted)
uniform float uPeak, uNight, uTime, uFog;
uniform float uCandH[24];
uniform int uFocus;
uniform vec3 uFogCol, uSun;
in vec2 aQuad; in uint aIdx;
out vec4 vCol; out vec2 vPos;

vec3 heatRamp(float v){
  vec3 a = vec3(1.0, 0.86, 0.45), b = vec3(0.98, 0.50, 0.20), c = vec3(0.86, 0.17, 0.16), d = vec3(0.45, 0.05, 0.22);
  return v < .33 ? mix(a, b, v / .33) : v < .66 ? mix(b, c, (v - .33) / .33) : mix(c, d, (v - .66) / .34);
}

void main(){
  ivec2 tc = ivec2(int(aIdx & 2047u), int(aIdx >> 11u));
  uvec4 A = texelFetch(uA, tc, 0), B = texelFetch(uB, tc, 0), C = texelFetch(uC, tc, 0);
  vec3 p = vec3(uintBitsToFloat(A.x), uintBitsToFloat(A.y), uintBitsToFloat(A.z));
  uint aux = A.w; int layer = int(aux & 15u);
  float la = uLayer[layer];
  gl_Position = vec4(0., 0., 2., 1.);
  if (la < 0.004) return;
  vec4 rgba = vec4(float(C.z & 255u), float((C.z >> 8u) & 255u), float((C.z >> 16u) & 255u), float(C.z >> 24u)) / 255.;
  vec3 col = rgba.rgb; float alpha = rgba.a * la;
  float night = uNight;

  if (layer == ${L.HEAT}) {
    vec4 w = vec4(float(C.w & 255u), float((C.w >> 8u) & 255u), float((C.w >> 16u) & 255u), float(C.w >> 24u)) / 255.;
    float v = clamp(dot(w, uProf) / uPeak, 0., 1.);
    col = heatRamp(v);
    alpha = la * smoothstep(0.05, 0.55, v) * 0.62;
    p.y += v * 3.0;
  } else if (layer == ${L.CAND}) {
    int ci = int((aux >> 8u) & 255u);
    float frac = uintBitsToFloat(C.w);
    float hgt = uCandH[ci];
    if (frac > hgt) return;
    bool foc = ci == uFocus;
    col = foc ? vec3(0.84, 0.22, 0.17) : col;
    float pulse = foc ? 0.75 + 0.25 * sin(uTime * 3.0 - frac * 18.0) : 1.0;
    alpha *= pulse * (frac > hgt - 0.03 ? 1.0 : 0.9);
  } else if (layer == ${L.STATION} || layer == ${L.RING}) {
    alpha *= 0.75 + 0.25 * sin(uTime * 2.0 + p.y * 0.2);
  } else {
    // day -> night: darken, then light up windows and street lamps
    col *= mix(1.0, 0.11, night);
    if ((aux & 16u) != 0u) {
      float on = step(0.45, fract(sin(float(aIdx) * 12.9898) * 43758.5453));
      col += vec3(1.0, 0.72, 0.38) * night * on * 0.95;
    }
    if ((aux & 32u) != 0u) { col += vec3(1.0, 0.68, 0.35) * night * 1.2; alpha = mix(alpha * 0.0, alpha, night); }
  }

  vec4 cam = uView * vec4(p, 1.);
  float d = -cam.z;
  if (d < 1.0) return;
  vec4 clip = uProj * cam;
  vec2 ndc = clip.xy / clip.w;
  if (abs(ndc.x) > 1.25 || abs(ndc.y) > 1.25) return;

  // fog towards the horizon colour
  float fog = 1.0 - exp(-d * uFog);
  col = mix(col, uFogCol, fog * (layer == ${L.HEAT} || layer == ${L.CAND} ? 0.35 : 0.85));

  mat3 V = mat3(uintBitsToFloat(B.x), uintBitsToFloat(B.y), uintBitsToFloat(B.z),
                uintBitsToFloat(B.y), uintBitsToFloat(B.w), uintBitsToFloat(C.x),
                uintBitsToFloat(B.z), uintBitsToFloat(C.x), uintBitsToFloat(C.y));
  mat3 J = mat3(uFocal.x / d, 0., 0.,
                0., uFocal.y / d, 0.,
                uFocal.x * cam.x / (d * d), uFocal.y * cam.y / (d * d), 0.);
  mat3 T = J * mat3(uView);
  mat3 cv = T * V * transpose(T);
  float a = cv[0][0] + 0.3, b = cv[0][1], c = cv[1][1] + 0.3;
  float mid = 0.5 * (a + c), rad = length(vec2(0.5 * (a - c), b));
  float l1 = mid + rad, l2 = max(mid - rad, 0.1);
  if (l2 <= 0.0) return;
  vec2 dir = abs(b) < 1e-6 ? (a >= c ? vec2(1., 0.) : vec2(0., 1.)) : normalize(vec2(b, l1 - a));
  vec2 major = min(sqrt(2. * l1), 900.) * dir;
  vec2 minor = min(sqrt(2. * l2), 900.) * vec2(dir.y, -dir.x);
  vCol = vec4(col, alpha);
  vPos = aQuad;
  gl_Position = vec4(ndc + (aQuad.x * major + aQuad.y * minor) * 2.0 / uViewport, clip.z / clip.w, 1.);
}`;

const FS = `#version 300 es
precision highp float;
in vec4 vCol; in vec2 vPos; out vec4 o;
void main(){
  float A = -dot(vPos, vPos);
  if (A < -4.0) discard;
  float B = exp(A) * vCol.a;
  if (B < 1.0 / 255.0) discard;
  o = vec4(B * vCol.rgb, B);
}`;

// ground: a large disc that fades into the sky
const GVS = `#version 300 es
in vec2 aP; uniform mat4 uView, uProj; out vec3 vW;
void main(){ vW = vec3(aP.x, 0., aP.y); gl_Position = uProj * uView * vec4(vW, 1.); }`;
const GFS = `#version 300 es
precision highp float; in vec3 vW; out vec4 o;
uniform vec3 uEye, uGround, uFogCol; uniform float uFog, uR;
void main(){
  float d = length(vW - uEye);
  float fog = 1.0 - exp(-d * uFog);
  float r = length(vW.xz);
  float ring = smoothstep(uR * 0.98, uR * 1.02, r) * 0.06;
  vec3 c = mix(uGround * (1.0 - ring), uFogCol, fog);
  float a = 1.0 - smoothstep(0.82, 1.0, fog);
  o = vec4(c * a, a);
}`;

const SORT_WORKER = `
let pos = null, layer = null, N = 0, key = null, cnt = new Uint32Array(65536);
onmessage = (e) => {
  const m = e.data;
  if (m.type === 'init') { pos = m.pos; layer = m.layer; N = m.n; key = new Uint16Array(N); return; }
  const v = m.row, vis = m.vis;
  let mn = Infinity, mx = -Infinity, k = 0;
  const sel = new Uint32Array(N), dep = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    if (!vis[layer[i]]) continue;
    const d = v[0] * pos[3 * i] + v[1] * pos[3 * i + 1] + v[2] * pos[3 * i + 2] + v[3];
    sel[k] = i; dep[k] = d; k++;
    if (d < mn) mn = d; if (d > mx) mx = d;
  }
  // camera looks down -z: most negative = farthest. Sort far -> near (back to front).
  const sc = 65535 / ((mx - mn) || 1);
  cnt.fill(0);
  for (let j = 0; j < k; j++) { const q = ((dep[j] - mn) * sc) | 0; key[j] = q; cnt[q]++; }
  let s = 0; for (let q = 0; q < 65536; q++) { const c = cnt[q]; cnt[q] = s; s += c; }
  const out = new Uint32Array(k);
  for (let j = 0; j < k; j++) out[cnt[key[j]]++] = sel[j];
  postMessage({ idx: out, count: k, id: m.id }, [out.buffer]);
};`;

export class SplatRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: true, premultipliedAlpha: true, powerPreference: 'high-performance' });
    if (!gl) throw new Error('webgl2');
    this.gl = gl;
    this.sp = this.program(VS, FS);
    this.gp = this.program(GVS, GFS);
    this.layer = new Float32Array(16);
    this.count = 0; this.sortBusy = false; this.sortId = 0; this.lastSort = null;
    this.worker = new Worker(URL.createObjectURL(new Blob([SORT_WORKER], { type: 'text/javascript' })));
    this.worker.onmessage = (e) => this.onSorted(e.data);

    this.vao = gl.createVertexArray(); gl.bindVertexArray(this.vao);
    const q = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, q);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-2, -2, 2, -2, -2, 2, 2, 2]), gl.STATIC_DRAW);
    let loc = gl.getAttribLocation(this.sp.p, 'aQuad'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    this.ib = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.ib);
    loc = gl.getAttribLocation(this.sp.p, 'aIdx'); gl.enableVertexAttribArray(loc); gl.vertexAttribIPointer(loc, 1, gl.UNSIGNED_INT, 0, 0); gl.vertexAttribDivisor(loc, 1);

    this.gvao = gl.createVertexArray(); gl.bindVertexArray(this.gvao);
    const g = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, g);
    const R = 14000; gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-R, -R, R, -R, -R, R, R, R]), gl.STATIC_DRAW);
    loc = gl.getAttribLocation(this.gp.p, 'aP'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
  }

  program(vs, fs) {
    const gl = this.gl, p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
      gl.attachShader(p, sh);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const nm = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[nm] = gl.getUniformLocation(p, nm); }
    return { p, u };
  }

  upload(data) {
    const gl = this.gl;
    this.n = data.n;
    const tex = (arr, unit) => {
      const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32UI, 2048, data.h, 0, gl.RGBA_INTEGER, gl.UNSIGNED_INT, arr);
      return t;
    };
    this.tex = [tex(data.A, 0), tex(data.B, 1), tex(data.C, 2)];
    this.worker.postMessage({ type: 'init', pos: data.pos, layer: data.layer, n: data.n }, [data.pos.buffer, data.layer.buffer]);
  }

  // ask for a new back-to-front order when the view moved enough or the visible layer set changed
  maybeSort(view, visMask) {
    const row = [view[2], view[6], view[10], view[14]];
    const key = visMask.join('');
    const L = this.lastSort;
    if (L && L.key === key && Math.abs(L.row[0] - row[0]) + Math.abs(L.row[1] - row[1]) + Math.abs(L.row[2] - row[2]) < 0.004 &&
        Math.abs(L.row[3] - row[3]) < 1.5) return;
    if (this.sortBusy) { this.pending = true; return; }
    this.sortBusy = true; this.pending = false;
    this.lastSort = { row, key };
    this.worker.postMessage({ type: 'sort', row, vis: visMask, id: ++this.sortId });
  }

  onSorted(m) {
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.ib);
    gl.bufferData(gl.ARRAY_BUFFER, m.idx, gl.DYNAMIC_DRAW);
    this.count = m.count; this.sortBusy = false;
    if (this.onFirstSort) { this.onFirstSort(); this.onFirstSort = null; }
  }

  render(cam, s) {
    const gl = this.gl, c = this.canvas;
    gl.viewport(0, 0, c.width, c.height);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    // ground
    let u = this.gp.u; gl.useProgram(this.gp.p);
    gl.uniformMatrix4fv(u.uView, false, cam.view); gl.uniformMatrix4fv(u.uProj, false, cam.proj);
    gl.uniform3fv(u.uEye, cam.eye); gl.uniform3fv(u.uGround, s.ground); gl.uniform3fv(u.uFogCol, s.fogCol);
    gl.uniform1f(u.uFog, s.fog); gl.uniform1f(u.uR, s.radius);
    gl.bindVertexArray(this.gvao); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    if (!this.count) return;
    u = this.sp.u; gl.useProgram(this.sp.p);
    gl.uniform1i(u.uA, 0); gl.uniform1i(u.uB, 1); gl.uniform1i(u.uC, 2);
    for (let i = 0; i < 3; i++) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, this.tex[i]); }
    gl.uniformMatrix4fv(u.uView, false, cam.view); gl.uniformMatrix4fv(u.uProj, false, cam.proj);
    gl.uniform2f(u.uFocal, cam.focal, cam.focal); gl.uniform2f(u.uViewport, c.width, c.height);
    gl.uniform1fv(u.uLayer, this.layer);
    gl.uniform4fv(u.uProf, s.prof); gl.uniform1f(u.uPeak, s.peak);
    gl.uniform1f(u.uNight, s.night); gl.uniform1f(u.uTime, s.time); gl.uniform1f(u.uFog, s.fog);
    gl.uniform1fv(u.uCandH, s.candH); gl.uniform1i(u.uFocus, s.focus);
    gl.uniform3fv(u.uFogCol, s.fogCol);
    gl.bindVertexArray(this.vao);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.count);
    gl.bindVertexArray(null);
  }
}
