window.DrawHostEngine = (() => {
  const { showScreen, cleanPlayerName } = window.DrawUI;
  const {
    DRAW_SECONDS,
    MAX_DRAWING_DATA_URL_LEN,
    ROOM_CODE_CHARS,
    ROOM_CODE_LENGTH
  } = window.DrawHostConstants;
  const { connectHost, sendTo, broadcast } = window.DrawHostNetwork;
  const { buildVotingOptions, scoreRound, getSortedStandings } = window.DrawHostScoring;
  const render = window.DrawHostRender;

  const prompts = window.CHRISTMAS_PROMPTS || [];

  const state = {
    roomCode: '',
    players: {},
    drawOrder: [],
    currentIndex: -1,
    currentLies: [],
    currentOptions: [],
    votes: {},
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
    const total = state.drawOrder.length;
    const done = state.drawOrder.filter(id => Boolean(state.players[id]?.drawing)).length;
    return { done, total };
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
        setTimeout(nextDrawing, 800);
      }
      return;
    }

    if (data.type === 'LIE' && state.phase === 'lie') {
      const artistId = state.drawOrder[state.currentIndex];
      if (conn.peer === artistId) return;

      const text = String(data.text || '').trim().slice(0, 40);
      if (!text) return;

      const alreadySent = state.currentLies.some(lie => lie.authorId === conn.peer);
      if (alreadySent) return;

      state.currentLies.push({ authorId: conn.peer, text });
      const needed = Math.max(0, getActivePlayerIds().length - 1);
      render.renderLieProgress(state.currentLies.length, needed);

      if (state.currentLies.length >= needed) {
        startVoting();
      }
      return;
    }

    if (data.type === 'VOTE' && state.phase === 'vote') {
      const artistId = state.drawOrder[state.currentIndex];
      if (conn.peer === artistId) return;

      const optionIndex = Number(data.index);
      if (!Number.isInteger(optionIndex) || optionIndex < 0 || optionIndex >= state.currentOptions.length) {
        return;
      }

      state.votes[conn.peer] = optionIndex;
      const needed = Math.max(0, getActivePlayerIds().length - 1);
      render.renderVoteProgress(Object.keys(state.votes).length, needed);

      if (Object.keys(state.votes).length >= needed) {
        revealResults();
      }
    }
  }

  function startGame() {
    clearDrawTimer();
    state.drawOrder = getActivePlayerIds();
    state.currentIndex = -1;
    state.usedPrompts = [];
    state.phase = 'drawing';

    state.drawOrder.forEach(id => {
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
        state.drawOrder.forEach(id => {
          const player = state.players[id];
          if (player && !player.drawing) {
            sendTo(player, { type: 'FORCE_SUBMIT' });
          }
        });
        setTimeout(nextDrawing, 1200);
      }
    }, 1000);
  }

  function nextDrawing() {
    clearDrawTimer();
    state.currentIndex++;

    if (state.currentIndex >= state.drawOrder.length) {
      endGame();
      return;
    }

    const artistId = state.drawOrder[state.currentIndex];
    const artist = state.players[artistId];
    if (!artist || !artist.drawing) {
      nextDrawing();
      return;
    }

    state.phase = 'lie';
    state.currentLies = [];
    state.votes = {};
    state.currentOptions = [];

    const needed = Math.max(0, getActivePlayerIds().length - 1);
    render.renderLieStage(artist.drawing, 0, needed);
    showScreen('screen-host-lie');

    Object.entries(state.players).forEach(([id, player]) => {
      if (id === artistId) {
        sendTo(player, { type: 'WAIT', msg: 'A te rajzod van a TV-n! Most pihenhetsz.' });
      } else {
        sendTo(player, { type: 'LIE' });
      }
    });
  }

  function startVoting() {
    const artistId = state.drawOrder[state.currentIndex];
    const artist = state.players[artistId];
    if (!artist) return;

    state.phase = 'vote';
    state.votes = {};
    state.currentOptions = buildVotingOptions(artistId, artist.prompt, state.currentLies);

    const needed = Math.max(0, getActivePlayerIds().length - 1);
    render.renderVoteStage(artist.drawing, state.currentOptions, 0, needed);
    showScreen('screen-host-vote');

    const safeOptions = state.currentOptions.map((opt, idx) => ({
      idx,
      text: opt.text
    }));

    Object.entries(state.players).forEach(([id, player]) => {
      if (id === artistId) {
        sendTo(player, { type: 'WAIT', msg: 'Drukkolj, hogy kitalálják a rajzodat!' });
      } else {
        sendTo(player, { type: 'VOTE', options: safeOptions });
      }
    });
  }

  function revealResults() {
    const artistId = state.drawOrder[state.currentIndex];
    const artist = state.players[artistId];
    if (!artist) return;

    state.phase = 'reveal';
    const { breakdown } = scoreRound({
      players: state.players,
      artistId,
      options: state.currentOptions,
      votes: state.votes
    });

    const sorted = getSortedStandings(state.players);
    render.renderReveal(artist.prompt, breakdown, sorted);
    showScreen('screen-host-reveal');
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
    state.drawOrder = [];
    state.currentIndex = -1;
    state.currentLies = [];
    state.currentOptions = [];
    state.votes = {};
    state.usedPrompts = [];

    render.renderLobby(state.roomCode, state.players);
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
    nextDrawing
  };
})();