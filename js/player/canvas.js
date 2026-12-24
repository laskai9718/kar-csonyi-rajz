window.DrawPlayerCanvas = (() => {
  let canvas = null;
  let ctx = null;
  let drawing = false;
  let currentColor = '#000000';
  let lineWidth = 5;
  let initialized = false;

  function getPos(e) {
    const rect = canvas.getBoundingClientRect();
    const touch = e.touches && e.touches[0];
    const clientX = touch ? touch.clientX : e.clientX;
    const clientY = touch ? touch.clientY : e.clientY;

    return {
      x: (clientX - rect.left) * (canvas.width / rect.width),
      y: (clientY - rect.top) * (canvas.height / rect.height)
    };
  }

  function startDraw(e) {
    if (!ctx) return;
    e.preventDefault();
    drawing = true;
    const pos = getPos(e);
    ctx.beginPath();
    ctx.moveTo(pos.x, pos.y);
  }

  function doDraw(e) {
    if (!drawing || !ctx) return;
    e.preventDefault();
    const pos = getPos(e);
    ctx.strokeStyle = currentColor;
    ctx.lineWidth = lineWidth;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineTo(pos.x, pos.y);
    ctx.stroke();
  }

  function endDraw() {
    drawing = false;
  }

  function clear() {
    if (!canvas || !ctx) return;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  function setColor(color) {
    currentColor = color;
    lineWidth = color.toLowerCase() === '#ffffff' ? 18 : 5;
  }

  function setLineWidth(width) {
    const parsed = Number(width);
    if (Number.isFinite(parsed) && parsed > 0) {
      lineWidth = parsed;
    }
  }

  function toDataUrl() {
    if (!canvas) return '';
    return canvas.toDataURL('image/png');
  }

  function init(canvasId = 'draw-canvas') {
    canvas = document.getElementById(canvasId);
    if (!canvas) return;
    ctx = canvas.getContext('2d');
    clear();

    if (initialized) return;
    initialized = true;

    canvas.addEventListener('mousedown', startDraw);
    canvas.addEventListener('mousemove', doDraw);
    window.addEventListener('mouseup', endDraw);
    canvas.addEventListener('mouseleave', endDraw);

    canvas.addEventListener('touchstart', startDraw, { passive: false });
    canvas.addEventListener('touchmove', doDraw, { passive: false });
    window.addEventListener('touchend', endDraw);
  }

  return {
    init,
    clear,
    setColor,
    setLineWidth,
    toDataUrl
  };
})();