window.DrawPlayerNetwork = (() => {
  const { ROOM_PREFIX } = window.DrawHostConstants;
  let peer = null;
  let conn = null;
  let sessionCounter = 0;

  function connect({
    roomCode,
    name,
    clientId,
    avatar,
    onOpen,
    onMessage,
    onError,
    onClose
  }) {
    const mySession = ++sessionCounter;

    if (conn) {
      try {
        conn.close();
      } catch {
        // ignore
      }
      conn = null;
    }

    if (peer) {
      try {
        peer.destroy();
      } catch {
        // ignore
      }
      peer = null;
    }

    let openedOnce = false;
    let closedNotified = false;

    const notifyClose = () => {
      if (closedNotified || mySession !== sessionCounter) return;
      closedNotified = true;
      onClose?.();
    };

    peer = new Peer();

    peer.on('open', () => {
      if (mySession !== sessionCounter) return;

      conn = peer.connect(ROOM_PREFIX + roomCode, {
        reliable: true
      });

      conn.on('open', () => {
        if (mySession !== sessionCounter) return;
        openedOnce = true;
        if (typeof onOpen === 'function') {
          onOpen();
        } else {
          conn.send({ type: 'JOIN', name, clientId, avatar });
        }
      });

      conn.on('data', data => {
        if (mySession !== sessionCounter) return;
        onMessage?.(data);
      });

      conn.on('error', err => {
        if (mySession !== sessionCounter) return;
        onError?.(err);
      });

      conn.on('close', () => {
        if (mySession !== sessionCounter) return;
        if (openedOnce) {
          notifyClose();
        }
      });
    });

    peer.on('disconnected', () => {
      if (mySession !== sessionCounter) return;
      if (openedOnce) {
        notifyClose();
      }
    });

    peer.on('error', err => {
      if (mySession !== sessionCounter) return;
      onError?.(err);
      if (openedOnce) {
        notifyClose();
      }
    });

    peer.on('close', () => {
      if (mySession !== sessionCounter) return;
      if (openedOnce) {
        notifyClose();
      }
    });
  }

  function send(payload) {
    if (conn && conn.open) {
      conn.send(payload);
    }
  }

  function disconnect() {
    sessionCounter++;
    if (conn) {
      try {
        conn.close();
      } catch {
        // ignore
      }
      conn = null;
    }
    if (peer) {
      try {
        peer.destroy();
      } catch {
        // ignore
      }
      peer = null;
    }
  }

  return {
    connect,
    send,
    disconnect
  };
})();