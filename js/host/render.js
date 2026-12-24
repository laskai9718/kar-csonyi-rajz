window.DrawHostRender = (() => {
  const { escapeHtml, renderQr } = window.DrawUI;
  const { MIN_PLAYERS } = window.DrawHostConstants;

  const DEFAULT_AVATAR =
    "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Ccircle cx='32' cy='32' r='32' fill='%23166534'/%3E%3Ccircle cx='32' cy='25' r='11' fill='%23ffda6b'/%3E%3Cpath d='M12 56c3-11 13-17 20-17s17 6 20 17' fill='%23ffda6b'/%3E%3C/svg%3E";

  const MEDALS = ['🥇', '🥈', '🥉'];

  function isSafeAvatarSrc(src) {
    if (typeof src !== 'string' || !src) return false;
    return /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(src);
  }

  function renderAvatarImg(player) {
    const src = isSafeAvatarSrc(player?.avatar) ? player.avatar : DEFAULT_AVATAR;
    const alt = escapeHtml(player?.name || 'Játékos');
    return `<img class="player-avatar-img" src="${src}" alt="${alt}" />`;
  }

  function renderLeaderboardRows(sortedStandings) {
    return sortedStandings
      .map(
        (p, idx) => `
          <div class="lb-row ${idx < 3 ? `rank-${idx + 1}` : ''}">
            <div class="lb-left">
              <span class="lb-medal">${MEDALS[idx] || `${idx + 1}.`}</span>
              ${renderAvatarImg(p)}
              <span>${escapeHtml(p.name)}</span>
            </div>
            <span class="lb-score">${p.score} pont</span>
          </div>
        `
      )
      .join('');
  }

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
      .map(
        p => `
          <div class="player-pill">
            ${renderAvatarImg(p)}
            <span>${escapeHtml(p.name)}</span>
          </div>
        `
      )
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
          .map(
            item => `
              <div class="reveal-card">
                <div class="player-pill" style="margin:0 auto;">
                  ${renderAvatarImg({ name: item.voterName, avatar: item.voterAvatar })}
                  <span><strong>${escapeHtml(item.voterName)}</strong>: ${item.rating} / 10</span>
                </div>
              </div>
            `
          )
          .join('');
      }
    }

    const sbEl = document.getElementById('scoreboard');
    if (sbEl) {
      sbEl.className = 'leaderboard-list';
      sbEl.innerHTML = renderLeaderboardRows(sortedStandings);
    }
  }

  function renderEnd(sortedStandings) {
    const winner = sortedStandings[0];
    const winnerEl = document.getElementById('winner-name');
    if (winnerEl) {
      winnerEl.innerHTML = winner
        ? `<span class="player-pill" style="font-size:1.35rem;">${renderAvatarImg(winner)}<span>${escapeHtml(winner.name)} (${winner.score} pont)</span></span>`
        : '';
    }

    const finalEl = document.getElementById('final-scoreboard');
    if (finalEl) {
      finalEl.className = 'leaderboard-list';
      finalEl.innerHTML = renderLeaderboardRows(sortedStandings);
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