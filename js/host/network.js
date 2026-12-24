window.DrawHostNetwork = (() => {
  const { ROOM_PREFIX } = window.DrawHostConstants;
  let peer = null;

  function connectHost({ roomCode, onOpen, onError, onMessage, onDisconnect }) {
    if (peer) {
      peer.destroy();
      peer = null;
    }

    peer = new Peer(ROOM_PREFIX + roomCode);

    peer.on('open', () => onOpen?.());
    peer.on('error', err => onError?.(err));
    peer.on('connection', conn => {
      conn.on('data', data => onMessage?.(conn, data));
      conn.on('close', () => onDisconnect?.(conn));
    });

    return peer;
  }

  function sendTo(player, payload) {
    if (player && player.conn && player.conn.open) {
      player.conn.send(payload);
    }
  }

  function broadcast(players, payload, excludeId = null) {
    Object.entries(players).forEach(([id, player]) => {
      if (id === excludeId) return;
      sendTo(player, payload);
    });
  }

  function destroy() {
    if (peer) {
      peer.destroy();
      peer = null;
    }
  }

  return {
    connectHost,
    sendTo,
    broadcast,
    destroy
  };
})();