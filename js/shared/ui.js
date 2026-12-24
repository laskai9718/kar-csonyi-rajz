window.DrawUI = (() => {
  function showScreen(id) {
    document.querySelectorAll('.screen').forEach(el => {
      el.classList.remove('active');
    });
    const target = document.getElementById(id);
    if (target) target.classList.add('active');
  }

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function cleanRoomCode(value) {
    return String(value ?? '')
      .toUpperCase()
      .replace(/[^A-Z]/g, '')
      .slice(0, 4);
  }

  function cleanPlayerName(value) {
    return String(value ?? '')
      .trim()
      .slice(0, 16);
  }

  function renderQr(container, roomCode, size = 160) {
    if (!container) return;
    container.innerHTML = '';
    if (typeof window.QRCode !== 'function') return;

    const joinUrl = `${window.location.origin}${window.location.pathname}?room=${encodeURIComponent(roomCode)}`;
    new window.QRCode(container, {
      text: joinUrl,
      width: size,
      height: size
    });
  }

  function bindEntryButtons({ onHost, onPlayer } = {}) {
    document.getElementById('btn-host')?.addEventListener('click', () => {
      onHost?.();
    });
    document.getElementById('btn-player')?.addEventListener('click', () => {
      onPlayer?.();
    });
  }

  return {
    showScreen,
    escapeHtml,
    cleanRoomCode,
    cleanPlayerName,
    renderQr,
    bindEntryButtons
  };
})();