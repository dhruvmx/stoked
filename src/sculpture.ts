// A trefoil swept with copper wire. Orthographic projection of a circular
// section is an ellipse with minor axis proportional to tangent depth.
const { sin, cos, PI, hypot, atan2 } = Math;
const tau = 2 * PI;
function center(t: number) {
  return [sin(t) + 2 * sin(2 * t), cos(t) - 2 * cos(2 * t), -1.18 * sin(3 * t)];
}
const wire = Array.from({ length: 310 }, (_, i) => {
  const t = (tau * i) / 310;
  const [x, y, z] = center(t);
  const [a, b, c] = center(t + 0.001);
  const length = hypot(a - x, b - y, c - z);
  return {
    x,
    y,
    z,
    u: (a - x) / length,
    v: (b - y) / length,
    w: (c - z) / length,
    t,
  };
});
export function sculpture(canvas: HTMLCanvasElement, reduced: MediaQueryList) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  let visible = false,
    frame = 0,
    last = 0,
    clock = 0;
  let yaw = 0,
    pitch = 0,
    dx = 0,
    dy = 0;
  const rings = wire.map(() => ({
    x: 0,
    y: 0,
    z: 0,
    angle: 0,
    r: 0,
    depth: 0,
  }));
  function draw() {
    if (!ctx) return;
    const { width, height } = canvas;
    const unit = Math.min(width / 7.8, height / 7.9);
    ctx.setTransform(unit, 0, 0, unit, width / 2, height * 0.515);
    ctx.clearRect(
      -width / unit,
      -height / unit,
      (width * 2) / unit,
      (height * 2) / unit,
    );
    const a = 0.38 + 0.23 * sin(clock * 0.48) + yaw;
    const b = -0.32 + 0.16 * sin(clock * 0.61) + pitch;
    const ca = cos(a),
      sa = sin(a),
      cb = cos(b),
      sb = sin(b);
    ctx.rotate(-0.35 + 0.09 * sin(clock * 0.4));
    wire.forEach(({ x, y, z, u, v, w, t }, i) => {
      const ring = rings[i],
        dz = z * ca - x * sa,
        dw = w * ca - u * sa;
      ring.x = x * ca + z * sa;
      ring.y = y * cb - dz * sb;
      ring.z = y * sb + dz * cb;
      ring.angle = atan2(v * cb - dw * sb, u * ca + w * sa);
      ring.depth = Math.abs(v * sb + dw * cb);
      ring.r =
        0.68 + 0.125 * cos(3 * t - clock * 1.6) + 0.055 * sin(6 * t + clock);
    });
    // Draw the distant strands first so crossings retain their silhouette.
    rings.sort((a, b) => a.z - b.z);
    ctx.lineWidth = Math.max(0.018, 1.3 / unit);
    for (const { x, y, z, angle, r, depth } of rings) {
      const light = (z + 2.5) / 5;
      const g = ctx.createLinearGradient(
        x - r * 0.6,
        y - r * 0.8,
        x + r * 0.6,
        y + r * 0.8,
      );
      g.addColorStop(0, "#ffe4ac");
      g.addColorStop(0.14, "#ff832f");
      g.addColorStop(0.42, "#ff4506");
      g.addColorStop(0.74, "#ff6016");
      g.addColorStop(1, "#ffca76");
      ctx.beginPath();
      ctx.ellipse(x, y, r * depth, r, angle, 0, tau);
      ctx.fillStyle = "rgba(10,3,0,.115)";
      ctx.fill();
      ctx.globalAlpha = Math.min(1, 0.32 + light * 0.94);
      ctx.strokeStyle = g;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }
  function animate(time: number) {
    frame = 0;
    if (!visible || document.hidden) return;
    if (reduced.matches) {
      clock = yaw = pitch = 0;
      draw();
      return;
    }
    frame = requestAnimationFrame(animate);
    if (time - last < 1000 / 60 - 1) return;
    const dt = Math.min(0.05, (time - last) / 1000);
    clock += dt;
    last = time;
    yaw += (dx - yaw) * (1 - Math.exp(-dt * 6));
    pitch += (dy - pitch) * (1 - Math.exp(-dt * 6));
    draw();
  }
  function wake() {
    if (!frame) frame = requestAnimationFrame(animate);
  }
  new ResizeObserver(() => {
    const scale = Math.min(1.75, devicePixelRatio, 1200 / canvas.clientWidth);
    canvas.width = Math.round(canvas.clientWidth * scale);
    canvas.height = Math.round(canvas.clientHeight * scale);
    draw();
  }).observe(canvas);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    wake();
  }).observe(canvas);
  document.addEventListener("visibilitychange", wake);
  reduced.addEventListener("change", wake);
  canvas.parentElement!.addEventListener("pointermove", (e) => {
    if (e.pointerType === "touch" || reduced.matches) return;
    const rect = canvas.getBoundingClientRect();
    dx = 0.55 * ((e.clientX - rect.x) / rect.width - 0.5);
    dy = 0.5 * ((e.clientY - rect.y) / rect.height - 0.5);
  });
  canvas.parentElement!.addEventListener("pointerleave", () => {
    dx = dy = 0;
  });
}
