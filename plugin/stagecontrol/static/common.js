// SPDX-FileCopyrightText: 2026 Dominik Zipperle
// SPDX-License-Identifier: GPL-3.0-or-later

// Shared by the control page and the display page.
'use strict';

// TEXT comes from texts.js, in OpenLP's language. data-text="key" sets an element's text,
// data-text-title="key" and the like set that attribute.
document.documentElement.lang = TEXT.language;
document.querySelectorAll('[data-text]').forEach((element) => { element.textContent = TEXT[element.dataset.text]; });
['placeholder', 'aria-label', 'title'].forEach((name) => {
  document.querySelectorAll(`[data-text-${name}]`).forEach((element) => {
    element.setAttribute(name, TEXT[element.getAttribute(`data-text-${name}`)]);
  });
});

const StageLink = {
  sockets: new Set(),  // the open websockets

  // Calls onState for every new operator choice. A push arrives over OpenLP's websocket.
  // The regular poll covers a lost socket. onOnline reports whether OpenLP answers.
  watchState(onState, onOnline) {
    let current = null;
    const accept = (state) => {
      if (current && current.boot === state.boot && state.revision < current.revision) return;
      state.receivedAt = performance.now();
      current = state;
      onState(state);
    };
    let lastAnswer = Date.now();
    const poll = async () => {
      try {
        const response = await fetch('/stagecontrol/api/state', {cache: 'no-store', signal: AbortSignal.timeout(4000)});
        if (!response.ok) throw new Error(response.status);
        accept(await response.json());
        // After a network outage or sleep, a websocket can be dead without the browser noticing. OpenLP drops a
        // silent one after 40 seconds at most, so open new ones after any longer gap. They start with the live slide.
        if (Date.now() - lastAnswer > 15000) [...this.sockets].forEach((socket) => socket.replace());
        lastAnswer = Date.now();
        onOnline(true);
      } catch (error) {
        onOnline(false);
      }
      setTimeout(poll, 2000);
    };
    poll();
    this.openSocket('/messages', (message) => {
      if (message.plugin === 'stagecontrol') accept(message.value);
    });
    return accept;
  },

  async openSocket(path, onMessage) {
    const retry = () => setTimeout(() => this.openSocket(path, onMessage), 2000);
    try {
      const system = await (await fetch('/api/v2/core/system', {cache: 'no-store'})).json();
      const socket = new WebSocket(`ws://${location.hostname}:${system.websocket_port}${path}`);
      socket.binaryType = 'arraybuffer';
      socket.onmessage = (event) => {
        const text = typeof event.data === 'string' ? event.data : new TextDecoder().decode(event.data);
        onMessage(JSON.parse(text));
      };
      socket.replace = () => {
        this.sockets.delete(socket);
        socket.onmessage = socket.onclose = null;  // closing a dead websocket can take a minute, so do not wait for it
        socket.close();
        this.openSocket(path, onMessage);
      };
      this.sockets.add(socket);
      socket.onclose = () => {
        this.sockets.delete(socket);
        retry();
      };
    } catch (error) {
      retry();
    }
  },

  // Seconds left right now, negative when over time.
  remaining(state) {
    const {remaining, running} = state.timer;
    return running ? remaining - (performance.now() - state.receivedAt) / 1000 : remaining;
  },

  // 754 -> "12:34", -65 -> "+1:05" (over time)
  formatTimer(seconds) {
    const over = seconds < 0;
    const total = over ? Math.floor(-seconds) : Math.ceil(seconds);
    const pad = (n) => String(n).padStart(2, '0');
    const hours = Math.floor(total / 3600);
    const minutes = Math.floor(total / 60) % 60;
    const text = hours ? `${hours}:${pad(minutes)}:${pad(total % 60)}` : `${minutes}:${pad(total % 60)}`;
    return (over ? '+' : '') + text;
  },

  timerLevel(state) {
    const left = this.remaining(state);
    if (left <= 0) return 'over';
    return left <= Math.min(300, state.timer.duration / 4) ? 'soon' : 'ok';
  }
};
