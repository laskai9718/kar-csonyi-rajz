window.DrawHost = (() => {
  const { ROOM_PREFIX } = window.DrawHostConstants;
  const engine = window.DrawHostEngine;

  function bindEvents() {
    document.querySelectorAll('.round-option-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const rounds = Number(btn.getAttribute('data-rounds'));
        engine.setRoundCount(rounds);
      });
    });

    document.getElementById('btn-start-game')?.addEventListener('click', engine.startGame);
    document.getElementById('btn-next-drawing')?.addEventListener('click', engine.nextRound);
    document.getElementById('btn-restart-game')?.addEventListener('click', () => location.reload());
  }

  return {
    start: engine.start,
    bindEvents,
    roomPrefix: ROOM_PREFIX
  };
})();