export function createTaskSocket({ onEvent, onStatusChange }) {
  let socket = null;
  let shouldRun = false;
  let retryAttempt = 0;
  let reconnectTimer = null;

  function setStatus(state, label) {
    onStatusChange?.(state, label);
  }

  function scheduleReconnect() {
    if (!shouldRun) return;
    const delay = Math.min(1000 * 2 ** retryAttempt, 15_000);
    retryAttempt += 1;
    setStatus('reconnecting', 'Reconnecting…');
    reconnectTimer = setTimeout(openSocket, delay);
  }

  function openSocket() {
    if (!shouldRun) return;
    clearTimeout(reconnectTimer);

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${protocol}//${window.location.host}/ws`;

    try {
      socket = new WebSocket(url);
    } catch {
      scheduleReconnect();
      return;
    }

    socket.addEventListener('open', () => {
      retryAttempt = 0;
      setStatus('connected', 'Live sync');
    });

    socket.addEventListener('message', (event) => {
      try {
        const msg = JSON.parse(event.data);
        onEvent?.(msg);
      } catch {
        // Ignore malformed payloads
      }
    });

    socket.addEventListener('close', (event) => {
      socket = null;
      if (!shouldRun || event.code === 1008) {
        setStatus('disconnected', 'Offline');
        return;
      }
      scheduleReconnect();
    });

    socket.addEventListener('error', () => {
      // Close handler manages reconnection
    });
  }

  return {
    connect() {
      shouldRun = true;
      retryAttempt = 0;
      openSocket();
    },
    disconnect() {
      shouldRun = false;
      clearTimeout(reconnectTimer);
      if (socket) {
        socket.close(1000, 'Signed out');
        socket = null;
      }
      setStatus('disconnected', 'Offline');
    },
  };
}
