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
    roundQueue: [],
    currentIndex: -1,
    currentRatings: {},
    lastResult: null,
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

  function getDrawProgressCounts() {
    const total = getActivePlayerIds().length;
    const done = getActivePlayerIds().filter(id => Boolean(state.players[id]?.drawing)).length;
    return { done, total };
  }

  function setRoundCount(count) {
    const num = Number(count);
    if (!ROUND_OPTIONS.includes(num)) return;
    state.selectedRounds = num;
    render.renderRoundSelector(state.selectedRounds);
  }

  function buildRoundQueue(playerIds, roundCount) {
    if (!playerIds.length) return [];
    const queue = [];
    for (let i = 0; i < roundCount; i++) {
      queue.push(playerIds[i % playerIds.length]);
    }
    return queue;
  }

  function getNeededRatersCount(artistId) {
    const ids = getActivePlayerIds();
    const others = ids.filter(id => id !== artistId);
    return others.length > 0 ? others.length : ids.length;
  }

  function handleMessage(conn, data) {
    if (!data || typeof data !== 'object') return;

    if (data.type === 'JOIN') {
      const name = cleanPlayerName(data.name) || 'Játékos';
      state.players[conn.peer] = {
        id: conn.peer,
        conn,
        name,
        score: 0,
        prompt: '',
        drawing: null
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
      player.drawing = data.image;
      const { done, total } = getDrawProgressCounts();
      render.renderDrawProgress(done, total);

      if (done === total && total > 0) {
        clearDrawTimer();
        setTimeout(startNextRatingRound, 800);
      }
      return;
    }

    if (data.type === 'RATE' && state.phase === 'rate') {
      const artistId = state.roundQueue[state.currentIndex];
      const hasOtherPlayers = getActivePlayerIds().some(id => id !== artistId);
      if (hasOtherPlayers && conn.peer === artistId) return;

      const rating = normalizeRating(data.rating);
      if (rating === null) return;

      state.currentRatings[conn.peer] = rating;
      const needed = getNeededRatersCount(artistId);
      const count = Object.keys(state.currentRatings).length;
      render.renderRateProgress(count, needed);

      if (count >= needed) {
        revealResults();
      }
    }
  }

  function startGame() {
    clearDrawTimer();
    const playerIds = getActivePlayerIds();
    if (!playerIds.length) return;

    state.roundQueue = buildRoundQueue(playerIds, state.selectedRounds);
    state.currentIndex = -1;
    state.currentRatings = {};
    state.lastResult = null;
    state.usedPrompts = [];
    state.phase = 'drawing';

    playerIds.forEach(id => {
      const player = state.players[id];
      player.drawing = null;
      player.score = 0;
      player.prompt = pickPrompt();
      sendTo(player, { type: 'DRAW', prompt: player.prompt });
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
        getActivePlayerIds().forEach(id => {
          const player = state.players[id];
          if (player && !player.drawing) {
            sendTo(player, { type: 'FORCE_SUBMIT' });
          }
        });
        setTimeout(startNextRatingRound, 1200);
      }
    }, 1000);
  }

  function startNextRatingRound() {
    clearDrawTimer();
    state.currentIndex++;

    if (state.currentIndex >= state.roundQueue.length) {
      endGame();
      return;
    }

    const artistId = state.roundQueue[state.currentIndex];
    const artist = state.players[artistId];
    if (!artist || !artist.drawing) {
      startNextRatingRound();
      return;
    }

    state.phase = 'rate';
    state.currentRatings = {};

    const needed = getNeededRatersCount(artistId);
    const hasOtherPlayers = getActivePlayerIds().some(id => id !== artistId);

    render.renderRateStage(
      state.currentIndex + 1,
      state.roundQueue.length,
      artist.name,
      artist.prompt,
      artist.drawing,
      0,
      needed
    );
    showScreen('screen-host-rate');

    Object.entries(state.players).forEach(([id, player]) => {
      if (hasOtherPlayers && id === artistId) {
        sendTo(player, { type: 'WAIT', msg: 'A te rajzod van a TV-n! A többiek most értékelnek.' });
      } else {
        sendTo(player, {
          type: 'RATE',
          artistName: artist.name,
          prompt: artist.prompt
        });
      }
    });
  }

  function revealResults() {
    const artistId = state.roundQueue[state.currentIndex];
    const artist = state.players[artistId];
    if (!artist) return;

    state.phase = 'reveal';
    const result = scoreRatingRound({
      players: state.players,
      artistId,
      ratings: state.currentRatings
    });
    state.lastResult = result;

    const sorted = getSortedStandings(state.players);
    render.renderReveal(artist.name, artist.prompt, artist.drawing, result, sorted);
    showScreen('screen-host-reveal');

    Object.values(state.players).forEach(player => {
      sendTo(player, {
        type: 'WAIT',
        msg: `Átlag: ${result.average} / 10! Nézd a TV-t.`
      });
    });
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
    state.roundQueue = [];
    state.currentIndex = -1;
    state.currentRatings = {};
    state.lastResult = null;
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
    nextRound: startNextRatingRound
  };
})();