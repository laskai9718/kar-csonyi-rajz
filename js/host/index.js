window.DrawHost = (() => {
  const { ROOM_PREFIX } = window.DrawHostConstants;
  const engine = window.DrawHostEngine;

  function bindEvents() {
    document.getElementById('btn-start-game')?.addEventListener('click', engine.startGame);
    document.getElementById('btn-next-drawing')?.addEventListener('click', engine.nextDrawing);
    document.getElementById('btn-restart-game')?.addEventListener('click', () => location.reload());
  }

  return {
    start: engine.start,
    bindEvents,
    roomPrefix: ROOM_PREFIX
  };
})();