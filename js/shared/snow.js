window.QuizSnow = (() => {
  const canvas = document.getElementById('snow');
  if (!canvas) return {};
  const ctx = canvas.getContext('2d');

  const INITIAL_PILE_HEIGHT = 26;
  const MAX_PILE_HEIGHT = 62;

  let width = 0;
  let height = 0;
  let flakes = [];
  let driftPhase = 0;
  let snowPileHeight = INITIAL_PILE_HEIGHT;
  let rafId = null;

  function createFlake(randomY = false) {
    const layer = Math.random();
    return {
      x: Math.random() * Math.max(width, 1),
      y: randomY ? Math.random() * Math.max(height, 1) : -12,
      r: layer < 0.35 ? 1.6 + Math.random() * 1.4 : layer < 0.8 ? 2.6 + Math.random() * 2.1 : 4.2 + Math.random() * 2.4,
      speedY: layer < 0.35 ? 0.55 + Math.random() * 0.55 : layer < 0.8 ? 1.05 + Math.random() * 0.9 : 1.7 + Math.random() * 1.2,
      swayAmp: 0.4 + Math.random() * 1.3,
      swaySpeed: 0.008 + Math.random() * 0.015,
      swayOffset: Math.random() * Math.PI * 2,
      alpha: layer < 0.35 ? 0.42 : layer < 0.8 ? 0.72 : 0.94
    };
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const targetCount = Math.min(130, Math.max(45, Math.floor((width * height) / 14000)));
    if (flakes.length === 0) {
      flakes = Array.from({ length: targetCount }, () => createFlake(true));
    } else if (flakes.length < targetCount) {
      const extra = Array.from({ length: targetCount - flakes.length }, () => createFlake(true));
      flakes.push(...extra);
    } else if (flakes.length > targetCount) {
      flakes.length = targetCount;
    }
  }

  function drawSnowDrift() {
    const baseY = height - snowPileHeight;
    const grad = ctx.createLinearGradient(0, baseY - 18, 0, height);
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.72)');
    grad.addColorStop(0.45, 'rgba(241, 248, 255, 0.92)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0.99)');

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, height + 4);
    ctx.lineTo(0, baseY);

    const steps = 8;
    for (let i = 0; i <= steps; i++) {
      const x = (width / steps) * i;
      const wave =
        Math.sin(i * 1.15 + driftPhase * 0.45) * 7 +
        Math.cos(i * 0.6 - driftPhase * 0.25) * 4;
      const cpX = x - width / (steps * 2);
      const cpY = baseY + wave * 0.6;
      if (i === 0) {
        ctx.lineTo(x, baseY + wave);
      } else {
        ctx.quadraticCurveTo(cpX, cpY, x, baseY + wave);
      }
    }

    ctx.lineTo(width, height + 4);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.shadowColor = 'rgba(255, 255, 255, 0.35)';
    ctx.shadowBlur = 14;
    ctx.fill();
    ctx.restore();
  }

  function tick() {
    ctx.clearRect(0, 0, width, height);
    driftPhase += 0.025;

    const floorY = height - snowPileHeight + 6;

    for (let i = 0; i < flakes.length; i++) {
      const f = flakes[i];
      f.y += f.speedY;
      f.x += Math.sin(driftPhase * 40 * f.swaySpeed + f.swayOffset) * 0.45 * f.swayAmp;

      if (f.x > width + 12) f.x = -12;
      if (f.x < -12) f.x = width + 12;

      if (f.y >= floorY) {
        snowPileHeight = Math.min(MAX_PILE_HEIGHT, snowPileHeight + 0.035);
        flakes[i] = createFlake(false);
        continue;
      }

      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255, 255, 255, ${f.alpha})`;
      ctx.fill();
    }

    drawSnowDrift();
    rafId = requestAnimationFrame(tick);
  }

  window.addEventListener('resize', resize, { passive: true });
  resize();
  rafId = requestAnimationFrame(tick);

  return {
    resetPile: () => {
      snowPileHeight = INITIAL_PILE_HEIGHT;
    },
    destroy: () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      window.removeEventListener('resize', resize);
    }
  };
})();