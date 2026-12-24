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
    rounds: [],
    currentIndex: -1,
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

  function setRoundCount(count) {
    const num = Number(count);
    if (!ROUND_OPTIONS.includes(num)) return;
    state.selectedRounds = num;
    render.renderRoundSelector(state.selectedRounds);
  }

  function buildRounds(playerIds, roundCount) {
    if (!playerIds.length) return [];
    const rounds = [];
    for (let i = 0; i < roundCount; i++) {
      rounds.push({
        roundNumber: i + 1,
        artistId: playerIds[i % playerIds.length],
        prompt: pickPrompt(),
        drawing: null,
        ratings: {}
      });
    }
    return rounds;
  }

  function getNeededRatersCount(artistId) {
    const ids = getActivePlayerIds();
    const others = ids.filter(id => id !== artistId);
    return others.length > 0 ? others.length : ids.length;
  }

  function startDrawingForRound(index) {
    clearDrawTimer();
    state.currentIndex = index;

    if (state.currentIndex >= state.rounds.length) {
      endGame();
      return;
    }

    const round = state.rounds[state.currentIndex];
    const artist = state.players[round.artistId];
    if (!round || !artist) {
      startDrawingForRound(state.currentIndex + 1);
      return;
    }

    state.phase = 'drawing';
    render.renderDrawProgress(0, 1);
    showScreen('screen-host-draw');

    Object.entries(state.players).forEach(([id, player]) => {
      if (id === round.artistId) {
        sendTo(player, {
          type: 'DRAW',
          prompt: round.prompt,
          roundNumber: round.roundNumber,
          totalRounds: state.rounds.length
        });
      } else {
        sendTo(player, {
          type: 'WAIT',
          msg: `${artist.name} épp rajzol (${round.roundNumber} / ${state.rounds.length}).`
        });
      }
    });

    let timeLeft = DRAW_SECONDS;
    render.renderDrawTimer(timeLeft);

    state.drawTimer = setInterval(() => {
      timeLeft--;
      render.renderDrawTimer(timeLeft);

      if (timeLeft <= 0) {
        clearDrawTimer();
        const currentRound = state.rounds[state.currentIndex];
        const currentArtist = currentRound ? state.players[currentRound.artistId] : null;
        if (currentRound && !currentRound.drawing && currentArtist) {
          sendTo(currentArtist, { type: 'FORCE_SUBMIT' });
        }
        setTimeout(() => startRatingForRound(), 1200);
      }
    }, 1000);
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

      const round = state.rounds[state.currentIndex];
      if (!round || round.artistId !== conn.peer || round.drawing) return;

      round.drawing = data.image;
      render.renderDrawProgress(1, 1);
      clearDrawTimer();
      setTimeout(startRatingForRound, 600);
      return;
    }

    if (data.type === 'RATE' && state.phase === 'rate') {
      const round = state.rounds[state.currentIndex];
      if (!round) return;

      const artistId = round.artistId;
      const hasOtherPlayers = getActivePlayerIds().some(id => id !== artistId);
      if (hasOtherPlayers && conn.peer === artistId) return;

      const rating = normalizeRating(data.rating);
      if (rating === null) return;

      round.ratings[conn.peer] = rating;
      const needed = getNeededRatersCount(artistId);
      const count = Object.keys(round.ratings).length;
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

    state.usedPrompts = [];
    state.rounds = buildRounds(playerIds, state.selectedRounds);
    state.currentIndex = -1;
    state.lastResult = null;

    playerIds.forEach(id => {
      const player = state.players[id];
      player.score = 0;
    });

    startDrawingForRound(0);
  }

  function startRatingForRound() {
    clearDrawTimer();
    const round = state.rounds[state.currentIndex];
    if (!round) {
      endGame();
      return;
    }

    const artist = state.players[round.artistId];
    if (!artist) {
      startDrawingForRound(state.currentIndex + 1);
      return;
    }

    state.phase = 'rate';
    const needed = getNeededRatersCount(round.artistId);
    const hasOtherPlayers = getActivePlayerIds().some(id => id !== round.artistId);
    const drawingSrc = round.drawing || '';

    render.renderRateStage(
      round.roundNumber,
      state.rounds.length,
      artist.name,
      round.prompt,
      drawingSrc,
      Object.keys(round.ratings).length,
      needed
    );
    showScreen('screen-host-rate');

    Object.entries(state.players).forEach(([id, player]) => {
      if (hasOtherPlayers && id === round.artistId) {
        sendTo(player, { type: 'WAIT', msg: 'A te rajzod van a TV-n! A többiek most értékelnek.' });
      } else {
        sendTo(player, {
          type: 'RATE',
          artistName: artist.name,
          prompt: round.prompt
        });
      }
    });
  }

  function revealResults() {
    const round = state.rounds[state.currentIndex];
    if (!round) return;

    const artist = state.players[round.artistId];
    if (!artist) return;

    state.phase = 'reveal';
    const result = scoreRatingRound({
      players: state.players,
      artistId: round.artistId,
      ratings: round.ratings
    });
    state.lastResult = result;

    const sorted = getSortedStandings(state.players);
    render.renderReveal(artist.name, round.prompt, round.drawing || '', result, sorted);
    showScreen('screen-host-reveal');

    Object.values(state.players).forEach(player => {
      sendTo(player, {
        type: 'WAIT',
        msg: `Átlag: ${result.average} / 10! Nézd a TV-t.`
      });
    });
  }

  function nextRound() {
    startDrawingForRound(state.currentIndex + 1);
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
    state.rounds = [];
    state.currentIndex = -1;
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
    nextRound
  };
})();