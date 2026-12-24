window.DrawPlayerNetwork = (() => {
  const { ROOM_PREFIX } = window.DrawHostConstants;
  let peer = null;
  let conn = null;

  function connect({ roomCode, name, onMessage, onError }) {
    if (peer) {
      peer.destroy();
      peer = null;
    }

    peer = new Peer();

    peer.on('open', () => {
      conn = peer.connect(ROOM_PREFIX + roomCode);

      conn.on('open', () => {
        conn.send({ type: 'JOIN', name });
      });

      conn.on('data', data => onMessage?.(data));

      conn.on('error', err => onError?.(err));
    });

    peer.on('error', err => onError?.(err));
  }

  function send(payload) {
    if (conn && conn.open) {
      conn.send(payload);
    }
  }

  function disconnect() {
    if (conn) {
      conn.close();
      conn = null;
    }
    if (peer) {
      peer.destroy();
      peer = null;
    }
  }

  return {
    connect,
    send,
    disconnect
  };
})();