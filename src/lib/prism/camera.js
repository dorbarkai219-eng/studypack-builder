// Ported from PRISM kit (web/core) for teach-E's Knowledge Universe. Engine unchanged except where noted.
// Orbit camera with eased fly-to transitions, mouse/touch input and optional idle orbit.
import { perspective, lookAt, mul, ease, clamp } from './math.js';

const D2R = Math.PI / 180;

export class OrbitCamera {
  constructor(el) {
    this.el = el;
    this.s = { t: [0, 0, 0], yaw: 30 * D2R, pitch: 35 * D2R, dist: 2600 };
    this.fly = null; this.idle = 0; this.orbit = false; this.lastInput = 0;
    this.fov = 42 * D2R;
    this.shift = [0, 0];   // NDC offset of the image centre (keeps the subject clear of UI panels)
    this.bind();
  }

  eye(s = this.s) {
    const cp = Math.cos(s.pitch);
    return [s.t[0] + s.dist * cp * Math.sin(s.yaw), s.t[1] + s.dist * Math.sin(s.pitch), s.t[2] + s.dist * cp * Math.cos(s.yaw)];
  }

  // pose: {t:[x,y,z], yaw(deg), pitch(deg), dist}
  flyTo(pose, ms = 2200) {
    const to = { t: pose.t.slice(), yaw: pose.yaw * D2R, pitch: pose.pitch * D2R, dist: pose.dist };
    let dy = (to.yaw - this.s.yaw) % (2 * Math.PI);
    if (dy > Math.PI) dy -= 2 * Math.PI; if (dy < -Math.PI) dy += 2 * Math.PI;
    to.yaw = this.s.yaw + dy;
    const from = { t: this.s.t.slice(), yaw: this.s.yaw, pitch: this.s.pitch, dist: this.s.dist };
    // pull back mid-flight on long moves, like a drone
    const span = Math.hypot(to.t[0] - from.t[0], to.t[2] - from.t[2]);
    this.fly = { from, to, t0: performance.now(), ms, lift: Math.min(span * 0.6, 1800) };
  }

  update(now, w, h) {
    if (this.fly) {
      const f = this.fly, k = clamp((now - f.t0) / f.ms, 0, 1), e = ease(k);
      const s = this.s;
      for (let i = 0; i < 3; i++) s.t[i] = f.from.t[i] + (f.to.t[i] - f.from.t[i]) * e;
      s.yaw = f.from.yaw + (f.to.yaw - f.from.yaw) * e;
      s.pitch = f.from.pitch + (f.to.pitch - f.from.pitch) * e;
      s.dist = f.from.dist + (f.to.dist - f.from.dist) * e + Math.sin(Math.PI * e) * f.lift;
      if (k >= 1) this.fly = null;
    } else if (this.orbit && now - this.lastInput > 3500) {
      this.s.yaw += 0.00006 * 16;
    }
    const eye = this.eye();
    this.view = lookAt(eye, this.s.t);
    const aspect = w / h;
    // narrow screens: widen the vertical field of view so the scene keeps its width
    const fovy = aspect < 0.8 ? Math.min(this.fov * 1.45, 72 * D2R) : this.fov;
    this.proj = perspective(fovy, aspect, 2, 30000);
    this.proj[8] = -this.shift[0]; this.proj[9] = -this.shift[1];
    this.vp = mul(this.proj, this.view);
    this.eyeP = eye;
    this.focal = h / (2 * Math.tan(fovy / 2));
    return this;
  }

  bind() {
    const el = this.el, pts = new Map();
    let last = null, pinch = null;
    const touched = () => { this.lastInput = performance.now(); this.fly = null; if (this.onInput) this.onInput(); };
    el.addEventListener('pointerdown', (e) => { el.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY, e.button, e.shiftKey]); last = null; pinch = null; });
    const end = (e) => { pts.delete(e.pointerId); last = null; pinch = null; };
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
    el.addEventListener('pointermove', (e) => {
      if (!pts.has(e.pointerId)) return;
      const p = pts.get(e.pointerId); p[0] = e.clientX; p[1] = e.clientY;
      const s = this.s;
      if (pts.size === 1) {
        if (last) {
          const dx = e.clientX - last[0], dy = e.clientY - last[1];
          if (p[2] === 2 || p[3]) this.pan(dx, dy);
          else { s.yaw -= dx * 0.005; s.pitch = clamp(s.pitch + dy * 0.004, 8 * D2R, 88 * D2R); }
          touched();
        }
        last = [e.clientX, e.clientY];
      } else if (pts.size === 2) {
        const [a, b] = [...pts.values()];
        const d = Math.hypot(a[0] - b[0], a[1] - b[1]), cx = (a[0] + b[0]) / 2, cy = (a[1] + b[1]) / 2;
        if (pinch) { s.dist = clamp(s.dist * pinch.d / d, 120, 7000); this.pan(cx - pinch.cx, cy - pinch.cy); touched(); }
        pinch = { d, cx, cy };
      }
    });
    el.addEventListener('wheel', (e) => { e.preventDefault(); this.s.dist = clamp(this.s.dist * Math.exp(e.deltaY * 0.0012), 120, 7000); touched(); }, { passive: false });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  pan(dx, dy) {
    const s = this.s, k = s.dist * 0.0012, cy = Math.cos(s.yaw), sy = Math.sin(s.yaw);
    s.t[0] += (-dx * cy - dy * sy) * k;
    s.t[2] += (dx * sy - dy * cy) * k;
    const r = Math.hypot(s.t[0], s.t[2]); if (r > 2200) { s.t[0] *= 2200 / r; s.t[2] *= 2200 / r; }
  }
}
