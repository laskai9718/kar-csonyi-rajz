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
    peerToClient: {},
    selectedRounds: DEFAULT_ROUNDS,
    totalBatches: DEFAULT_ROUNDS,
    currentBatch: 0,
    batchToken: 0,
    batchPrompt: '',
    batchItems: [],
    currentItemIndex: -1,
    usedPrompts: [],
    drawTimer: null,
    ratingTransitionTimer: null,
    revealLockItemIndex: -1,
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

  function isValidAvatar(dataUrl) {
    if (typeof dataUrl !== 'string' || !dataUrl) return false;
    if (dataUrl.length > 180000) return false;
    return /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(dataUrl);
  }

  function resolveClientId(conn, data) {
    if (data && typeof data.clientId === 'string' && data.clientId.trim()) {
      return data.clientId.trim().slice(0, 80);
    }
    if (conn && state.peerToClient[conn.peer]) {
      return state.peerToClient[conn.peer];
    }
    return conn?.peer || '';
  }

  function clearDrawTimer() {
    if (state.drawTimer) {
      clearInterval(state.drawTimer);
      state.drawTimer = null;
    }
  }

  function clearRatingTransitionTimer() {
    if (state.ratingTransitionTimer) {
      clearTimeout(state.ratingTransitionTimer);
      state.ratingTransitionTimer = null;
    }
  }

  function clearAllTimers() {
    clearDrawTimer();
    clearRatingTransitionTimer();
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

  function scheduleRatingTransition(delayMs, expectedToken) {
    clearRatingTransitionTimer();
    state.ratingTransitionTimer = setTimeout(() => {
      state.ratingTransitionTimer = null;
      if (expectedToken !== state.batchToken || state.phase !== 'drawing') return;
      startNextRatingItem(expectedToken);
    }, delayMs);
  }

  function startDrawBatch(batchIndex) {
    clearAllTimers();
    const playerIds = getActivePlayerIds();
    if (!playerIds.length) return;

    const token = ++state.batchToken;
    const sharedPrompt = pickPrompt();
    state.currentBatch = batchIndex;
    state.batchPrompt = sharedPrompt;
    state.phase = 'drawing';
    state.revealLockItemIndex = -1;
    state.batchItems = playerIds.map(id => ({
      artistId: id,
      prompt: sharedPrompt,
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
          prompt: sharedPrompt,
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
      if (token !== state.batchToken || state.phase !== 'drawing') {
        clearDrawTimer();
        return;
      }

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
        scheduleRatingTransition(1200, token);
      }
    }, 1000);
  }

  function startNextRatingItem(expectedToken = state.batchToken) {
    if (expectedToken !== state.batchToken) return;
    clearAllTimers();

    const activeIds = getActivePlayerIds();
    if (!activeIds.length) {
      endGame();
      return;
    }

    while (true) {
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
      const artist = item ? state.players[item.artistId] : null;
      if (item && artist) {
        state.phase = 'rate';
        const needed = getNeededRatersCount(item.artistId);
        const hasOtherPlayers = activeIds.some(id => id !== item.artistId);
        const overallIndex = state.currentBatch * activeIds.length + state.currentItemIndex + 1;
        const overallTotal = state.totalBatches * activeIds.length;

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
        return;
      }
    }
  }

  function revealCurrentItem() {
    if (state.phase !== 'rate') return;
    if (state.revealLockItemIndex === state.currentItemIndex) return;

    const item = state.batchItems[state.currentItemIndex];
    if (!item) return;

    const artist = state.players[item.artistId];
    if (!artist) return;

    state.revealLockItemIndex = state.currentItemIndex;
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

    const clientId = resolveClientId(conn, data);
    if (!clientId) return;

    if (data.type === 'JOIN') {
      const name = cleanPlayerName(data.name) || 'Játékos';
      const avatar = isValidAvatar(data.avatar) ? data.avatar : '';
      const existing = state.players[clientId];

      state.players[clientId] = {
        id: clientId,
        peerId: conn.peer,
        conn,
        name,
        avatar: avatar || existing?.avatar || '',
        score: existing ? existing.score : 0
      };
      state.peerToClient[conn.peer] = clientId;

      render.renderPlayers(state.players);

      if (state.phase === 'drawing') {
        const myItem = state.batchItems.find(entry => entry.artistId === clientId && !entry.submitted);
        if (myItem) {
          sendTo(state.players[clientId], {
            type: 'DRAW',
            prompt: state.batchPrompt || myItem.prompt,
            roundNumber: state.currentBatch + 1,
            totalRounds: state.totalBatches
          });
          return;
        }
      }

      if (state.phase === 'rate') {
        const item = state.batchItems[state.currentItemIndex];
        const hasOtherPlayers = getActivePlayerIds().some(id => id !== item?.artistId);
        if (item && (!hasOtherPlayers || item.artistId !== clientId)) {
          const artist = state.players[item.artistId];
          sendTo(state.players[clientId], {
            type: 'RATE',
            artistName: artist?.name || 'Rajzoló',
            prompt: item.prompt
          });
          return;
        }
      }

      sendTo(state.players[clientId], {
        type: 'WAIT',
        msg: existing ? `Üdv vissza, ${name}! Nézd a TV-t!` : `Üdv, ${name}! Nézd a TV-t!`
      });
      return;
    }

    state.peerToClient[conn.peer] = clientId;
    const player = state.players[clientId];
    if (!player) return;
    player.conn = conn;
    player.peerId = conn.peer;

    if (data.type === 'DRAWING' && state.phase === 'drawing') {
      if (!isValidDrawing(data.image)) return;
      const item = state.batchItems.find(entry => entry.artistId === clientId);
      if (!item || item.submitted) return;

      item.drawing = data.image;
      item.submitted = true;

      const { done, total } = getDrawProgressCounts();
      render.renderDrawProgress(done, total);

      if (done === total && total > 0) {
        clearDrawTimer();
        scheduleRatingTransition(700, state.batchToken);
      }
      return;
    }

    if (data.type === 'RATE' && state.phase === 'rate') {
      const item = state.batchItems[state.currentItemIndex];
      if (!item) return;

      const artistId = item.artistId;
      const hasOtherPlayers = getActivePlayerIds().some(id => id !== artistId);
      if (hasOtherPlayers && clientId === artistId) return;

      const rating = normalizeRating(data.rating);
      if (rating === null) return;

      item.ratings[clientId] = rating;
      const needed = getNeededRatersCount(artistId);
      const count = Object.keys(item.ratings).length;
      render.renderRateProgress(count, needed);

      if (count >= needed) {
        revealCurrentItem();
      }
    }
  }

  function startGame() {
    clearAllTimers();
    const playerIds = getActivePlayerIds();
    if (!playerIds.length) return;

    window.QuizSnow?.resetPile?.();
    state.usedPrompts = [];
    state.totalBatches = state.selectedRounds;
    playerIds.forEach(id => {
      state.players[id].score = 0;
    });

    startDrawBatch(0);
  }

  function endGame() {
    clearAllTimers();
    state.phase = 'end';
    const sorted = getSortedStandings(state.players);
    render.renderEnd(sorted);
    showScreen('screen-host-end');
  }

  function start() {
    clearAllTimers();
    window.QuizSnow?.resetPile?.();
    state.phase = 'lobby';
    state.roomCode = generateRoomCode();
    state.players = {};
    state.peerToClient = {};
    state.batchToken++;
    state.batchPrompt = '';
    state.revealLockItemIndex = -1;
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
        const clientId = state.peerToClient[conn.peer] || conn.peer;
        delete state.peerToClient[conn.peer];
        const player = state.players[clientId];
        if (!player) return;

        if (state.phase === 'lobby') {
          delete state.players[clientId];
          render.renderPlayers(state.players);
        } else if (player.peerId === conn.peer) {
          player.conn = null;
        }
      }
    });
  }

  return {
    start,
    startGame,
    setRoundCount,
    nextRound: () => startNextRatingItem(state.batchToken)
  };
})();