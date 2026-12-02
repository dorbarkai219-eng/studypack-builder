// Ported from PRISM kit (web/core) for teach-E's Knowledge Universe. Engine unchanged except where noted.
// SplatBuffer: collects anisotropic Gaussian splats on the CPU, then packs them into
// three RGBA32UI textures (2048 wide) that the renderer reads with texelFetch.
//   texel A: x, y, z (float bits), aux (bits 0-3 layer, 4 window, 5 night-light, 8-15 param)
//   texel B: covariance xx, xy, xz, yy (float bits)
//   texel C: covariance yz, zz (float bits), colour rgba8, extra (u32 or float bits, per layer)
export const L = { GROUND: 0, ROAD: 1, BUILD: 2, FAR: 3, GREEN: 4, RAIL: 5, HEAT: 6, STATION: 7, CAND: 8, RING: 9, WATER: 10, LABEL: 11 };
export const F = { WINDOW: 16, NIGHT: 32 };
export const TW = 2048;

export class SplatBuffer {
  constructor(cap = 1 << 18) { this.n = 0; this.alloc(cap); }
  alloc(cap) {
    const old = this.u;
    this.cap = cap;
    this.u = new Uint32Array(cap * 12);
    this.f = new Float32Array(this.u.buffer);
    if (old) this.u.set(old.subarray(0, this.n * 12));
  }
  // centre, covariance (6), rgba 0-255, aux bits, extra u32
  push(x, y, z, c, r, g, b, a, aux, extra = 0) {
    if (this.n === this.cap) this.alloc(this.cap * 2);
    const o = this.n * 12, f = this.f, u = this.u;
    f[o] = x; f[o + 1] = y; f[o + 2] = z; u[o + 3] = aux >>> 0;
    f[o + 4] = c[0]; f[o + 5] = c[1]; f[o + 6] = c[2]; f[o + 7] = c[3];
    f[o + 8] = c[4]; f[o + 9] = c[5];
    u[o + 10] = ((a & 255) << 24 | (b & 255) << 16 | (g & 255) << 8 | (r & 255)) >>> 0;
    u[o + 11] = extra >>> 0;
    this.n++;
  }
  // flat/oriented disk: sizes su, sv along unit axes u, v; thickness sn along n = u x v
  disk(x, y, z, u, su, v, sv, n, sn, rgb, a, aux, extra = 0) {
    const c = cov3(u, su, v, sv, n, sn);
    this.push(x, y, z, c, rgb[0], rgb[1], rgb[2], a, aux, extra);
  }
  ball(x, y, z, sx, sy, sz, rgb, a, aux, extra = 0) {
    this.push(x, y, z, [sx * sx, 0, 0, sy * sy, 0, sz * sz], rgb[0], rgb[1], rgb[2], a, aux, extra);
  }
  // pack into texture-shaped arrays + the arrays the depth sorter needs
  finalize() {
    const N = this.n, H = Math.ceil(N / TW), A = new Uint32Array(TW * H * 4), B = new Uint32Array(TW * H * 4), C = new Uint32Array(TW * H * 4);
    const pos = new Float32Array(N * 3), layer = new Uint8Array(N), u = this.u, f = this.f;
    for (let i = 0; i < N; i++) {
      const o = i * 12, t = i * 4;
      A[t] = u[o]; A[t + 1] = u[o + 1]; A[t + 2] = u[o + 2]; A[t + 3] = u[o + 3];
      B[t] = u[o + 4]; B[t + 1] = u[o + 5]; B[t + 2] = u[o + 6]; B[t + 3] = u[o + 7];
      C[t] = u[o + 8]; C[t + 1] = u[o + 9]; C[t + 2] = u[o + 10]; C[t + 3] = u[o + 11];
      pos[i * 3] = f[o]; pos[i * 3 + 1] = f[o + 1]; pos[i * 3 + 2] = f[o + 2];
      layer[i] = u[o + 3] & 15;
    }
    return { n: N, h: H, A, B, C, pos, layer };
  }
}

// covariance  su^2 uu' + sv^2 vv' + sn^2 nn'  -> [xx, xy, xz, yy, yz, zz]
export function cov3(u, su, v, sv, n, sn) {
  const a = su * su, b = sv * sv, c = sn * sn;
  return [
    a * u[0] * u[0] + b * v[0] * v[0] + c * n[0] * n[0],
    a * u[0] * u[1] + b * v[0] * v[1] + c * n[0] * n[1],
    a * u[0] * u[2] + b * v[0] * v[2] + c * n[0] * n[2],
    a * u[1] * u[1] + b * v[1] * v[1] + c * n[1] * n[1],
    a * u[1] * u[2] + b * v[1] * v[2] + c * n[1] * n[2],
    a * u[2] * u[2] + b * v[2] * v[2] + c * n[2] * n[2]];
}

export const packU8x4 = (a, b, c, d) => ((d & 255) << 24 | (c & 255) << 16 | (b & 255) << 8 | (a & 255)) >>> 0;
const fv = new Float32Array(1), uv = new Uint32Array(fv.buffer);
export const fbits = (x) => { fv[0] = x; return uv[0]; };
