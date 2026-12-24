window.DrawPlayer = (() => {
  const { cleanRoomCode, cleanPlayerName } = window.DrawUI;
  const canvas = window.DrawPlayerCanvas;
  const network = window.DrawPlayerNetwork;
  const render = window.DrawPlayerRender;

  const CLIENT_ID_KEY = 'draw_client_id';
  const AVATAR_KEY = 'draw_avatar';
  const NAME_KEY = 'draw_player_name';
  const ROOM_KEY = 'draw_room_code';
  const AVATAR_SIZE = 96;

  let submittedDrawing = false;
  let submittedRating = false;
  let currentAvatar = '';
  let lastSession = null;

  function getOrCreateClientId() {
    try {
      let id = localStorage.getItem(CLIENT_ID_KEY);
      if (!id) {
        id = (window.crypto?.randomUUID?.() || `p_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`);
        localStorage.setItem(CLIENT_ID_KEY, id);
      }
      return id;
    } catch {
      return `p_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    }
  }

  const clientId = getOrCreateClientId();

  function loadSavedProfile() {
    try {
      const savedAvatar = localStorage.getItem(AVATAR_KEY) || '';
      const savedName = localStorage.getItem(NAME_KEY) || '';
      const savedRoom = cleanRoomCode(localStorage.getItem(ROOM_KEY) || '');

      if (savedAvatar) {
        currentAvatar = savedAvatar;
        const preview = document.getElementById('avatar-preview');
        if (preview) preview.src = savedAvatar;
      }

      const nameInput = document.getElementById('input-name');
      if (nameInput && savedName && !nameInput.value) {
        nameInput.value = savedName;
      }

      const roomInput = document.getElementById('input-room');
      if (roomInput && savedRoom && !roomInput.value) {
        roomInput.value = savedRoom;
      }
    } catch {
      // localStorage nem elérhető
    }
  }

  function resizeAvatarToDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('read_error'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('img_error'));
        img.onload = () => {
          const out = document.createElement('canvas');
          out.width = AVATAR_SIZE;
          out.height = AVATAR_SIZE;
          const ctx = out.getContext('2d');
          if (!ctx) return reject(new Error('ctx_error'));

          const scale = Math.max(AVATAR_SIZE / img.width, AVATAR_SIZE / img.height);
          const drawW = img.width * scale;
          const drawH = img.height * scale;
          const dx = (AVATAR_SIZE - drawW) / 2;
          const dy = (AVATAR_SIZE - drawH) / 2;

          ctx.clearRect(0, 0, AVATAR_SIZE, AVATAR_SIZE);
          ctx.drawImage(img, dx, dy, drawW, drawH);

          resolve(out.toDataURL('image/jpeg', 0.78));
        };
        img.src = String(reader.result || '');
      };
      reader.readAsDataURL(file);
    });
  }

  function sendJoinPayload(roomCode, name) {
    network.send({
      type: 'JOIN',
      clientId,
      name,
      avatar: currentAvatar
    });
  }

  function submitDrawing() {
    if (submittedDrawing) return;
    submittedDrawing = true;
    network.send({ type: 'DRAWING', clientId, image: canvas.toDataUrl() });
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
          network.send({ type: 'RATE', clientId, rating });
          render.showWait(`Értékelés elküldve: ${rating} / 10`);
        }
      );
    }
  }

  function connectWithSession(roomCode, name, isReconnect = false) {
    lastSession = { roomCode, name };
    try {
      localStorage.setItem(ROOM_KEY, roomCode);
      localStorage.setItem(NAME_KEY, name);
    } catch {
      // ignore
    }

    render.setJoinError('');
    render.showWait(
      isReconnect
        ? 'Megszakadt a kapcsolat, újracsatlakozás...'
        : 'Csatlakozás a szobához...'
    );

    network.connect({
      roomCode,
      name,
      clientId,
      avatar: currentAvatar,
      onOpen: () => {
        sendJoinPayload(roomCode, name);
      },
      onMessage: handleMessage,
      onError: () => {
        render.setJoinError('Nem sikerült kapcsolódni. Ellenőrizd a szobakódot!');
      },
      onClose: () => {
        if (!lastSession) return;
        render.showWait('Kapcsolat bontva, újracsatlakozás...');
        setTimeout(() => {
          if (!lastSession) return;
          connectWithSession(lastSession.roomCode, lastSession.name, true);
        }, 1800);
      }
    });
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

    connectWithSession(roomCode, name, false);
  }

  function bindEvents() {
    loadSavedProfile();

    document.getElementById('input-avatar')?.addEventListener('change', async e => {
      const file = e.target?.files?.[0];
      if (!file) return;
      try {
        const dataUrl = await resizeAvatarToDataUrl(file);
        currentAvatar = dataUrl;
        const preview = document.getElementById('avatar-preview');
        if (preview) preview.src = dataUrl;
        try {
          localStorage.setItem(AVATAR_KEY, dataUrl);
        } catch {
          // ignore quota error
        }
      } catch {
        render.setJoinError('A kép nem tölthető be, próbálj másikat.');
      }
    });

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