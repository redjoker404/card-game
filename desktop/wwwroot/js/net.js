const Net = (() => {
  const hasBridge = !!(window.chrome && chrome.webview);
  let role = null; // 'host' | 'guest' | null
  let ws = null;
  let handlers = {};

  function on(type, fn) {
    handlers[type] = fn;
  }

  function emit(type, data) {
    handlers[type]?.(data);
  }

  function postHost(obj) {
    if (!hasBridge) throw new Error("多人模式需要使用桌面版《烬域》客户端");
    chrome.webview.postMessage(JSON.stringify(obj));
  }

  if (hasBridge) {
    chrome.webview.addEventListener("message", (e) => {
      let msg = e.data;
      if (typeof msg === "string") {
        try { msg = JSON.parse(msg); } catch { return; }
      }
      if (!msg || !msg.t) return;

      if (msg.t === "from_guest") {
        let payload = msg.payload;
        if (typeof payload === "string") {
          try { payload = JSON.parse(payload); } catch { return; }
        }
        emit("guest", payload);
        return;
      }
      emit(msg.t, msg);
    });
  }

  async function hostStart() {
    role = "host";
    return new Promise((resolve) => {
      const prev = handlers.host_result;
      on("host_result", (msg) => {
        handlers.host_result = prev;
        resolve(msg);
      });
      try {
        postHost({ cmd: "hostStart" });
      } catch (err) {
        resolve({ ok: false, message: err.message });
      }
    });
  }

  async function hostStop() {
    if (role === "host") postHost({ cmd: "hostStop" });
    role = null;
  }

  function sendToGuest(payload) {
    postHost({ cmd: "sendGuest", payload: JSON.stringify(payload) });
  }

  async function decodeRoom(code) {
    return new Promise((resolve) => {
      const prev = handlers.decode_result;
      on("decode_result", (msg) => {
        handlers.decode_result = prev;
        resolve(msg);
      });
      try {
        postHost({ cmd: "decodeRoom", code });
      } catch (err) {
        resolve({ ok: false, msg: err.message });
      }
    });
  }

  async function guestJoin(code, hello) {
    role = "guest";
    const decoded = await decodeRoom(code);
    if (!decoded.ok) throw new Error(decoded.msg || "房间码无效");

    return new Promise((resolve, reject) => {
      ws = new WebSocket(decoded.ws);
      ws.onopen = () => {
        ws.send(JSON.stringify({ t: "hello", ...hello }));
        resolve({ ip: decoded.ip, port: decoded.port });
      };
      ws.onerror = () => reject(new Error("连接失败：请确认双方同一局域网，且房主已开房"));
      ws.onclose = () => emit("disconnected");
      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          emit("host", msg);
        } catch { /* ignore */ }
      };
    });
  }

  function sendToHost(payload) {
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    ws.send(JSON.stringify(payload));
  }

  function disconnect() {
    try { ws?.close(); } catch { /* ignore */ }
    ws = null;
    if (role === "host") {
      try { postHost({ cmd: "hostStop" }); } catch { /* ignore */ }
    }
    role = null;
  }

  function getRole() {
    return role;
  }

  function available() {
    return hasBridge;
  }

  return {
    available,
    on,
    hostStart,
    hostStop,
    sendToGuest,
    guestJoin,
    sendToHost,
    disconnect,
    getRole,
  };
})();
