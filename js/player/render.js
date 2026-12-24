window.DrawPlayerRender = (() => {
  const { showScreen } = window.DrawUI;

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

  function showLie() {
    const input = document.getElementById('input-lie');
    if (input) input.value = '';
    showScreen('screen-phone-lie');
  }

  function showVote(options, onSelect) {
    const container = document.getElementById('phone-vote-options');
    if (!container) return;

    container.innerHTML = '';
    (options || []).forEach(opt => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'option-btn';
      btn.textContent = opt.text;
      btn.addEventListener('click', () => onSelect?.(opt.idx));
      container.appendChild(btn);
    });

    showScreen('screen-phone-vote');
  }

  return {
    setJoinError,
    showWait,
    showDraw,
    showLie,
    showVote
  };
})();