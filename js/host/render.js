window.DrawHostRender = (() => {
  const { escapeHtml, renderQr } = window.DrawUI;
  const { MIN_PLAYERS } = window.DrawHostConstants;

  function renderLobby(roomCode, players) {
    const codeEl = document.getElementById('room-code-display');
    if (codeEl) codeEl.textContent = roomCode;

    const qrEl = document.getElementById('qrcode');
    renderQr(qrEl, roomCode, 160);

    renderPlayers(players);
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

  function renderLieStage(drawingDataUrl, done, total) {
    const img = document.getElementById('tv-drawing');
    if (img) img.src = drawingDataUrl;
    renderLieProgress(done, total);
  }

  function renderLieProgress(done, total) {
    const el = document.getElementById('lie-progress');
    if (el) el.textContent = `${done} / ${total}`;
  }

  function renderVoteStage(drawingDataUrl, options, done, total) {
    const img = document.getElementById('tv-drawing-vote');
    if (img) img.src = drawingDataUrl;

    const grid = document.getElementById('tv-options');
    if (grid) {
      grid.innerHTML = options
        .map((opt, i) => `<div class="tv-option">${i + 1}. ${escapeHtml(opt.text)}</div>`)
        .join('');
    }

    renderVoteProgress(done, total);
  }

  function renderVoteProgress(done, total) {
    const el = document.getElementById('vote-progress');
    if (el) el.textContent = `${done} / ${total}`;
  }

  function renderReveal(realPrompt, breakdown, sortedStandings) {
    const realEl = document.getElementById('reveal-real');
    if (realEl) realEl.textContent = realPrompt;

    const listEl = document.getElementById('reveal-list');
    if (listEl) {
      listEl.innerHTML = breakdown.map(item => {
        const tag = item.isReal
          ? `EREDETI – ${escapeHtml(item.authorName)}`
          : `Ál-cím: ${escapeHtml(item.authorName)}`;
        const votersText = item.voterNames.length > 0
          ? item.voterNames.map(escapeHtml).join(', ')
          : 'senki';

        return `
          <div class="reveal-card ${item.isReal ? 'correct' : ''}">
            <strong>"${escapeHtml(item.text)}"</strong> (${tag})<br />
            <small>Erre szavaztak: ${votersText}</small>
          </div>
        `;
      }).join('');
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
    renderPlayers,
    renderDrawTimer,
    renderDrawProgress,
    renderLieStage,
    renderLieProgress,
    renderVoteStage,
    renderVoteProgress,
    renderReveal,
    renderEnd
  };
})();