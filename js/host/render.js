window.DrawHostRender = (() => {
  const { escapeHtml, renderQr } = window.DrawUI;
  const { MIN_PLAYERS } = window.DrawHostConstants;

  function renderLobby(roomCode, players, selectedRounds = 5) {
    const codeEl = document.getElementById('room-code-display');
    if (codeEl) codeEl.textContent = roomCode;

    const qrEl = document.getElementById('qrcode');
    renderQr(qrEl, roomCode, 160);

    renderRoundSelector(selectedRounds);
    renderPlayers(players);
  }

  function renderRoundSelector(selectedRounds) {
    document.querySelectorAll('.round-option-btn').forEach(btn => {
      const value = Number(btn.getAttribute('data-rounds'));
      btn.classList.toggle('active-round', value === Number(selectedRounds));
    });
  }

  function renderPlayers(players) {
    const list = document.getElementById('host-players');
    if (!list) return;

    const entries = Object.values(players);
    list.innerHTML = entries
      .map(p => `<div class="player-pill">${escapeHtml(p.name)}</div>`)
      .join('');

    const startBtn = document.getElementById('btn-start-game');
    if (startBtn) {
      startBtn.style.display = entries.length >= MIN_PLAYERS ? 'inline-block' : 'none';
    }
  }

  function renderDrawTimer(seconds) {
    const el = document.getElementById('draw-timer');
    if (el) el.textContent = seconds;
  }

  function renderDrawProgress(done, total) {
    const el = document.getElementById('draw-progress');
    if (el) el.textContent = `${done} / ${total}`;
  }

  function renderRateStage(roundNumber, totalRounds, artistName, promptText, drawingDataUrl, done, total) {
    const counterEl = document.getElementById('rate-round-counter');
    if (counterEl) counterEl.textContent = `${roundNumber} / ${totalRounds}. rajz`;

    const artistEl = document.getElementById('rate-artist-name');
    if (artistEl) artistEl.textContent = artistName || '';

    const promptEl = document.getElementById('rate-prompt-text');
    if (promptEl) promptEl.textContent = promptText || '';

    const img = document.getElementById('tv-drawing-rate');
    if (img) img.src = drawingDataUrl;

    renderRateProgress(done, total);
  }

  function renderRateProgress(done, total) {
    const el = document.getElementById('rate-progress');
    if (el) el.textContent = `${done} / ${total}`;
  }

  function renderReveal(artistName, realPrompt, drawingDataUrl, result, sortedStandings) {
    const img = document.getElementById('tv-drawing-reveal');
    if (img) img.src = drawingDataUrl;

    const artistEl = document.getElementById('reveal-artist');
    if (artistEl) artistEl.textContent = artistName || '';

    const realEl = document.getElementById('reveal-real');
    if (realEl) realEl.textContent = realPrompt || '';

    const avgEl = document.getElementById('reveal-average');
    if (avgEl) {
      avgEl.textContent = result.count > 0
        ? `${result.average} / 10 (+${result.pointsAwarded} pont)`
        : 'Nem érkezett értékelés';
    }

    const listEl = document.getElementById('reveal-list');
    if (listEl) {
      if (!result.entries || result.entries.length === 0) {
        listEl.innerHTML = '<div class="reveal-card">Még nem érkezett értékelés erre a rajzra.</div>';
      } else {
        listEl.innerHTML = result.entries
          .map(item => `
            <div class="reveal-card">
              <strong>${escapeHtml(item.voterName)}</strong>: ${item.rating} / 10
            </div>
          `)
          .join('');
      }
    }

    const sbEl = document.getElementById('scoreboard');
    if (sbEl) {
      sbEl.innerHTML = sortedStandings
        .map(p => `<div>${escapeHtml(p.name)}: <strong>${p.score} pont</strong></div>`)
        .join('');
    }
  }

  function renderEnd(sortedStandings) {
    const winner = sortedStandings[0];
    const winnerEl = document.getElementById('winner-name');
    if (winnerEl) {
      winnerEl.textContent = winner ? `${winner.name} (${winner.score} pont)` : '';
    }

    const finalEl = document.getElementById('final-scoreboard');
    if (finalEl) {
      finalEl.innerHTML = sortedStandings
        .map((p, idx) => `<h3>${idx + 1}. ${escapeHtml(p.name)} – ${p.score} pont</h3>`)
        .join('');
    }
  }

  return {
    renderLobby,
    renderRoundSelector,
    renderPlayers,
    renderDrawTimer,
    renderDrawProgress,
    renderRateStage,
    renderRateProgress,
    renderReveal,
    renderEnd
  };
})();