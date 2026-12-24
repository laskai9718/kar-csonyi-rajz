window.DrawPlayerRender = (() => {
  const { showScreen } = window.DrawUI;
  const { MIN_RATING, MAX_RATING } = window.DrawHostConstants;

  function setJoinError(msg) {
    const el = document.getElementById('join-error');
    if (el) el.textContent = msg || '';
  }

  function showWait(msg) {
    const el = document.getElementById('phone-wait-msg');
    if (el) el.textContent = msg || 'Várakozás...';
    showScreen('screen-phone-wait');
  }

  function showDraw(prompt, onInitCanvas) {
    const promptEl = document.getElementById('phone-prompt');
    if (promptEl) promptEl.textContent = prompt || '';
    showScreen('screen-phone-draw');
    onInitCanvas?.();
  }

  function showRate({ artistName, prompt }, onSelectRating) {
    const artistEl = document.getElementById('phone-rate-artist');
    if (artistEl) artistEl.textContent = artistName ? `Rajzoló: ${artistName}` : '';

    const promptEl = document.getElementById('phone-rate-prompt');
    if (promptEl) promptEl.textContent = prompt || '';

    const container = document.getElementById('phone-rate-buttons');
    if (container) {
      container.innerHTML = '';
      for (let score = MIN_RATING; score <= MAX_RATING; score++) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'rate-btn';
        btn.textContent = String(score);
        btn.addEventListener('click', () => onSelectRating?.(score));
        container.appendChild(btn);
      }
    }

    showScreen('screen-phone-rate');
  }

  return {
    setJoinError,
    showWait,
    showDraw,
    showRate
  };
})();