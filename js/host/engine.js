window.DrawHostEngine = (() => {
  const { showScreen, cleanPlayerName } = window.DrawUI;
  const {
    DRAW_SECONDS,
    DEFAULT_ROUNDS,
    ROUND_OPTIONS,
    MAX_DRAWING_DATA_URL_LEN,
    ROOM_CODE_CHARS,
    ROOM_CODE_LENGTH
  } = window.DrawHostConstants;
  const { connectHost, sendTo } = window.DrawHostNetwork;
  const { normalizeRating, scoreRatingRound, getSortedStandings } = window.DrawHostScoring;
  const render = window.DrawHostRender;

  const prompts = window.CHRISTMAS_PROMPTS || [];

  const state = {
    roomCode: '',
    players: {},
    selectedRounds: DEFAULT_ROUNDS,
    totalBatches: DEFAULT_ROUNDS,
    currentBatch: 0,
    batchItems: [],
    currentItemIndex: -1,
    usedPrompts: [],
    drawTimer: null,
    phase: 'lobby'
  };

  function generateRoomCode() {
    let code = '';
    for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
      code += ROOM_CODE_CHARS[Math.floor(Math.random() * ROOM_CODE_CHARS.length)];
    }
    return code;
  }

  function pickPrompt() {
    const unused = prompts.filter(p => !state.usedPrompts.includes(p));
    const pool = unused.length > 0 ? unused : prompts;
    const chosen = pool[Math.floor(Math.random() * pool.length)] || 'Karácsonyi meglepetés';
    state.usedPrompts.push(chosen);
    return chosen;
  }

  function isValidDrawing(dataUrl) {
    if (typeof dataUrl !== 'string') return false;
    if (dataUrl.length > MAX_DRAWING_DATA_URL_LEN) return false;
    return /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(dataUrl);
  }

  function clearDrawTimer() {
    if (state.drawTimer) {
      clearInterval(state.drawTimer);
      state.drawTimer = null;
    }
  }

  function getActivePlayerIds() {
    return Object.keys(state.players);
  }

  function setRoundCount(count) {
    const num = Number(count);
    if (!ROUND_OPTIONS.includes(num)) return;
    state.selectedRounds = num;
    render.renderRoundSelector(state.selectedRounds);
  }

  function getNeededRatersCount(artistId) {
    const ids = getActivePlayerIds();
    const others = ids.filter(id => id !== artistId);
    return others.length > 0 ? others.length : ids.length;
  }

  function getDrawProgressCounts() {
    const total = state.batchItems.length;
    const done = state.batchItems.filter(item => item.submitted).length;
    return { done, total };
  }

  function startDrawBatch(batchIndex) {
    clearDrawTimer();
    const playerIds = getActivePlayerIds();
    if (!playerIds.length) return;

    state.currentBatch = batchIndex;
    state.phase = 'drawing';
    state.batchItems = playerIds.map(id => ({
      artistId: id,
      prompt: pickPrompt(),
      drawing: null,
      submitted: false,
      ratings: {}
    }));
    state.currentItemIndex = -1;

    state.batchItems.forEach(item => {
      const player = state.players[item.artistId];
      if (player) {
        sendTo(player, {
          type: 'DRAW',
          prompt: item.prompt,
          roundNumber: state.currentBatch + 1,
          totalRounds: state.totalBatches
        });
      }
    });

    showScreen('screen-host-draw');
    const { done, total } = getDrawProgressCounts();
    render.renderDrawProgress(done, total);

    let timeLeft = DRAW_SECONDS;
    render.renderDrawTimer(timeLeft);

    state.drawTimer = setInterval(() => {
      timeLeft--;
      render.renderDrawTimer(timeLeft);

      if (timeLeft <= 0) {
        clearDrawTimer();
        state.batchItems.forEach(item => {
          if (!item.submitted) {
            const player = state.players[item.artistId];
            if (player) sendTo(player, { type: 'FORCE_SUBMIT' });
          }
        });
        setTimeout(() => startNextRatingItem(), 1200);
      }
    }, 1000);
  }

  function startNextRatingItem() {
    clearDrawTimer();
    state.currentItemIndex++;

    if (state.currentItemIndex >= state.batchItems.length) {
      if (state.currentBatch + 1 < state.totalBatches) {
        startDrawBatch(state.currentBatch + 1);
      } else {
        endGame();
      }
      return;
    }

    const item = state.batchItems[state.currentItemIndex];
    const artist = state.players[item.artistId];
    if (!item || !artist) {
      startNextRatingItem();
      return;
    }

    state.phase = 'rate';
    const needed = getNeededRatersCount(item.artistId);
    const hasOtherPlayers = getActivePlayerIds().some(id => id !== item.artistId);
    const overallIndex = state.currentBatch * getActivePlayerIds().length + state.currentItemIndex + 1;
    const overallTotal = state.totalBatches * getActivePlayerIds().length;

    render.renderRateStage(
      overallIndex,
      overallTotal,
      artist.name,
      item.prompt,
      item.drawing || '',
      Object.keys(item.ratings).length,
      needed
    );
    showScreen('screen-host-rate');

    Object.entries(state.players).forEach(([id, player]) => {
      if (hasOtherPlayers && id === item.artistId) {
        sendTo(player, { type: 'WAIT', msg: 'A te rajzod van a TV-n! A többiek most értékelnek.' });
      } else {
        sendTo(player, {
          type: 'RATE',
          artistName: artist.name,
          prompt: item.prompt
        });
      }
    });
  }

  function revealCurrentItem() {
    const item = state.batchItems[state.currentItemIndex];
    if (!item) return;

    const artist = state.players[item.artistId];
    if (!artist) return;

    state.phase = 'reveal';
    const result = scoreRatingRound({
      players: state.players,
      artistId: item.artistId,
      ratings: item.ratings
    });

    const sorted = getSortedStandings(state.players);
    render.renderReveal(artist.name, item.prompt, item.drawing || '', result, sorted);
    showScreen('screen-host-reveal');

    Object.values(state.players).forEach(player => {
      sendTo(player, {
        type: 'WAIT',
        msg: `Átlag: ${result.average} / 10! Nézd a TV-t.`
      });
    });
  }

  function handleMessage(conn, data) {
    if (!data || typeof data !== 'object') return;

    if (data.type === 'JOIN') {
      const name = cleanPlayerName(data.name) || 'Játékos';
      state.players[conn.peer] = {
        id: conn.peer,
        conn,
        name,
        score: 0
      };
      render.renderPlayers(state.players);
      sendTo(state.players[conn.peer], {
        type: 'WAIT',
        msg: `Üdv, ${name}! Nézd a TV-t!`
      });
      return;
    }

    const player = state.players[conn.peer];
    if (!player) return;

    if (data.type === 'DRAWING' && state.phase === 'drawing') {
      if (!isValidDrawing(data.image)) return;
      const item = state.batchItems.find(entry => entry.artistId === conn.peer);
      if (!item || item.submitted) return;

      item.drawing = data.image;
      item.submitted = true;

      const { done, total } = getDrawProgressCounts();
      render.renderDrawProgress(done, total);

      if (done === total && total > 0) {
        clearDrawTimer();
        setTimeout(startNextRatingItem, 700);
      }
      return;
    }

    if (data.type === 'RATE' && state.phase === 'rate') {
      const item = state.batchItems[state.currentItemIndex];
      if (!item) return;

      const artistId = item.artistId;
      const hasOtherPlayers = getActivePlayerIds().some(id => id !== artistId);
      if (hasOtherPlayers && conn.peer === artistId) return;

      const rating = normalizeRating(data.rating);
      if (rating === null) return;

      item.ratings[conn.peer] = rating;
      const needed = getNeededRatersCount(artistId);
      const count = Object.keys(item.ratings).length;
      render.renderRateProgress(count, needed);

      if (count >= needed) {
        revealCurrentItem();
      }
    }
  }

  function startGame() {
    clearDrawTimer();
    const playerIds = getActivePlayerIds();
    if (!playerIds.length) return;

    state.usedPrompts = [];
    state.totalBatches = state.selectedRounds;
    playerIds.forEach(id => {
      state.players[id].score = 0;
    });

    startDrawBatch(0);
  }

  function endGame() {
    clearDrawTimer();
    state.phase = 'end';
    const sorted = getSortedStandings(state.players);
    render.renderEnd(sorted);
    showScreen('screen-host-end');
  }

  function start() {
    clearDrawTimer();
    state.phase = 'lobby';
    state.roomCode = generateRoomCode();
    state.players = {};
    state.selectedRounds = DEFAULT_ROUNDS;
    state.totalBatches = DEFAULT_ROUNDS;
    state.currentBatch = 0;
    state.batchItems = [];
    state.currentItemIndex = -1;
    state.usedPrompts = [];

    render.renderLobby(state.roomCode, state.players, state.selectedRounds);
    showScreen('screen-host-lobby');

    connectHost({
      roomCode: state.roomCode,
      onMessage: handleMessage,
      onDisconnect: conn => {
        if (!state.players[conn.peer]) return;
        if (state.phase === 'lobby') {
          delete state.players[conn.peer];
          render.renderPlayers(state.players);
        } else {
          state.players[conn.peer].conn = null;
        }
      }
    });
  }

  return {
    start,
    startGame,
    setRoundCount,
    nextRound: startNextRatingItem
  };
})();