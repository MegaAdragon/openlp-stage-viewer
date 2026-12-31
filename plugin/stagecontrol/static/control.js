// SPDX-FileCopyrightText: 2026 Dominik Zipperle
// SPDX-License-Identifier: GPL-3.0-or-later
'use strict';

const $ = (id) => document.getElementById(id);
let state = null;
let token = sessionStorage.getItem('openlp-token') || '';

/* ---------- Sending ---------- */

// Asks until the login works. Returns false if the operator closes the dialog with Escape.
async function askLogin() {
  const dialog = $('login');
  $('login-error').hidden = true;
  for (;;) {
    dialog.returnValue = '';
    dialog.showModal();
    await new Promise((resolve) => dialog.addEventListener('close', resolve, {once: true}));
    const password = $('password').value;
    $('password').value = '';
    if (dialog.returnValue !== 'login') return false;
    const response = await fetch('/api/v2/core/login', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({username: $('user').value, password})
    });
    if (response.ok) {
      token = (await response.json()).token;
      sessionStorage.setItem('openlp-token', token);
      return true;
    }
    $('login-error').hidden = false;
  }
}

let errorUntil = 0;  // keeps an error on the page although OpenLP answers the next poll

async function send(path, body) {
  try {
    const response = await fetch('/stagecontrol/api/' + path, {
      method: 'POST',
      headers: {'Content-Type': 'application/json', Authorization: token},
      body: JSON.stringify(body)
    });
    if (response.status === 401) {
      if ($('login').open) return;
      return await askLogin() ? send(path, body) : undefined;
    }
    if (!response.ok) throw new Error((await response.json()).error);
    accept(await response.json());
  } catch (error) {
    $('status').textContent = TEXT.failed.replace('{error}', () => error.message);
    $('status').hidden = false;
    errorUntil = Date.now() + 6000;
  }
}

/* ---------- Showing ---------- */

function show(next) {
  const first = !state;
  const lengthChanged = first || state.timer.duration !== next.timer.duration;
  state = next;
  document.querySelectorAll('[data-view]').forEach((button) => {
    const active = button.dataset.view === state.view;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', active);
  });
  $('toggle').textContent = state.timer.running ? TEXT.pause : TEXT.start;
  if (lengthChanged) $('minutes').value = Math.round(state.timer.duration / 60);
  $('shown').hidden = !state.message;
  $('shown').textContent = TEXT.on_stage_now.replace('{message}', () => state.message);
  tick();
}

function tick() {
  if (!state) return;
  $('time').textContent = StageLink.formatTimer(StageLink.remaining(state));
  $('time').className = StageLink.timerLevel(state);
}

const accept = StageLink.watchState(show, (online) => {
  if (online && Date.now() < errorUntil) return;
  $('status').textContent = TEXT.no_connection;
  $('status').hidden = online;
});
setInterval(tick, 200);

/* ---------- Buttons ---------- */

document.querySelectorAll('[data-view]').forEach((button) => {
  button.onclick = () => send('state', {view: button.dataset.view});
});
$('toggle').onclick = () => send('timer', {action: state && state.timer.running ? 'pause' : 'start'});
document.querySelector('[data-timer]').onclick = () => send('timer', {action: 'reset'});
document.querySelectorAll('[data-add]').forEach((button) => {
  button.onclick = () => send('timer', {action: 'add', seconds: Number(button.dataset.add)});
});
$('length').onsubmit = (event) => {
  event.preventDefault();
  send('timer', {action: 'set', seconds: Math.round(Number($('minutes').value) * 60)});
};
$('message-form').onsubmit = (event) => {
  event.preventDefault();
  send('state', {message: $('message').value});
};
$('clear').onclick = () => {
  $('message').value = '';
  send('state', {message: ''});
};

// "localhost" only works on this computer, so show the address that other devices can use.
(async () => {
  let origin = location.origin;
  if (['localhost', '127.0.0.1'].includes(location.hostname)) {
    const {address} = await (await fetch('/stagecontrol/api/address')).json();
    if (address) origin = `http://${address}:${location.port}`;
  }
  $('address').textContent = $('address').href = `${origin}/stagecontrol/display`;
})();
