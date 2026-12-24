window.DrawPlayer = (() => {
  const { cleanRoomCode, cleanPlayerName } = window.DrawUI;
  const canvas = window.DrawPlayerCanvas;
  const network = window.DrawPlayerNetwork;
  const render = window.DrawPlayerRender;

  let submittedDrawing = false;
  let submittedRating = false;

  function submitDrawing() {
    if (submittedDrawing) return;
    submittedDrawing = true;
    network.send({ type: 'DRAWING', image: canvas.toDataUrl() });
    render.showWait('Rajz elküldve! Várd meg a többieket.');
  }

  function handleMessage(data) {
    if (!data || typeof data !== 'object') return;

    if (data.type === 'WAIT') {
      render.showWait(data.msg);
      return;
    }

    if (data.type === 'DRAW') {
      submittedDrawing = false;
      render.showDraw(data.prompt, () => canvas.init('draw-canvas'));
      return;
    }

    if (data.type === 'FORCE_SUBMIT') {
      submitDrawing();
      return;
    }

    if (data.type === 'RATE') {
      submittedRating = false;
      render.showRate(
        { artistName: data.artistName, prompt: data.prompt },
        rating => {
          if (submittedRating) return;
          submittedRating = true;
          network.send({ type: 'RATE', rating });
          render.showWait(`Értékelés elküldve: ${rating} / 10`);
        }
      );
    }
  }

  function joinGame() {
    const roomInput = document.getElementById('input-room');
    const nameInput = document.getElementById('input-name');

    const roomCode = cleanRoomCode(roomInput?.value);
    const name = cleanPlayerName(nameInput?.value);

    if (roomCode.length !== 4) {
      render.setJoinError('Adj meg egy 4 betűs szobakódot!');
      return;
    }
    if (!name) {
      render.setJoinError('Add meg a neved!');
      return;
    }

    render.setJoinError('');
    render.showWait('Csatlakozás a szobához...');

    network.connect({
      roomCode,
      name,
      onMessage: handleMessage,
      onError: () => {
        render.setJoinError('Nem sikerült kapcsolódni. Ellenőrizd a szobakódot!');
      }
    });
  }

  function bindEvents() {
    document.getElementById('btn-join-game')?.addEventListener('click', joinGame);

    document.querySelectorAll('.color-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const color = btn.getAttribute('data-color');
        if (color) {
          canvas.setColor(color);
          document.querySelectorAll('.color-btn').forEach(el => {
            el.classList.toggle('active-color', el === btn);
          });
        }
      });
    });

    document.getElementById('btn-clear-canvas')?.addEventListener('click', () => canvas.clear());
    document.getElementById('btn-submit-drawing')?.addEventListener('click', submitDrawing);
  }

  return {
    bindEvents,
    joinGame
  };
})();