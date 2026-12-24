window.DrawUI = (() => {
  function showScreen(id) {
    document.querySelectorAll('.screen').forEach(el => {
      el.classList.toggle('active', el.id === id);
    });
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, m => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[m]));
  }

  function cleanRoomCode(code) {
    return String(code || '').trim().toUpperCase().slice(0, 4);
  }

  function cleanPlayerName(name) {
    return String(name || '').trim().slice(0, 15);
  }

  function getJoinUrl(roomCode) {
    const url = new URL(window.location.href);
    url.searchParams.set('room', cleanRoomCode(roomCode));
    return url.toString();
  }

  function renderQr(container, roomCode, size = 160) {
    if (!container) return;
    container.innerHTML = '';
    if (typeof QRCode === 'function') {
      new QRCode(container, { text: getJoinUrl(roomCode), width: size, height: size });
    }
  }

  return {
    showScreen,
    escapeHtml,
    cleanRoomCode,
    cleanPlayerName,
    getJoinUrl,
    renderQr
  };
})();