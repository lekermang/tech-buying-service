(function () {
  const canvas = document.getElementById("sphere");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const particles = Array.from({ length: 180 }, () => ({
    a: Math.random() * Math.PI * 2,
    r: 40 + Math.random() * 70,
    s: 0.002 + Math.random() * 0.01,
  }));
  let state = "idle";
  window.AtomSphere = {
    setState(next) {
      state = next;
      const label = document.getElementById("stateLabel");
      if (label) label.textContent = next;
    },
  };
  function color() {
    if (state === "listen") return "#ff8a42";
    if (state === "think") return "#9564f4";
    if (state === "success") return "#f5c96b";
    if (state === "speak") return "#56d8c4";
    return "#367eff";
  }
  function tick() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const cx = canvas.width / 2;
    const cy = canvas.height / 2;
    const glow = ctx.createRadialGradient(cx, cy, 10, cx, cy, 120);
    glow.addColorStop(0, "rgba(185,215,255,0.35)");
    glow.addColorStop(1, "rgba(5,8,16,0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, 120, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(185,215,255,0.45)";
    ctx.beginPath();
    ctx.arc(cx, cy, 86, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = color();
    for (const p of particles) {
      p.a += p.s * (state === "idle" ? 1 : 2.2);
      const x = cx + Math.cos(p.a) * p.r;
      const y = cy + Math.sin(p.a * 1.1) * p.r * 0.72;
      ctx.globalAlpha = 0.7;
      ctx.fillRect(x, y, 2, 2);
    }
    ctx.globalAlpha = 1;
    requestAnimationFrame(tick);
  }
  tick();
})();
