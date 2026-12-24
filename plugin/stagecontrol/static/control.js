'use strict';

const $ = (id) => document.getElementById(id);
let state = null;
let token = sessionStorage.getItem('openlp-token') || '';

/* ---------- Sending ---------- */

function askLogin(failed) {
  $('login-error').hidden = !failed;
  const dialog = $('login');
  dialog.returnValue = '';
  dialog.showModal();
  return new Promise((resolve) => {
    dialog.addEventListener('close', async () => {
      const response = await fetch('/api/v2/core/login', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({username: $('user').value, password: $('password').value})
      });
      $('password').value = '';
      if (response.ok) {
        token = (await response.json()).token;
        sessionStorage.setItem('openlp-token', token);
      }
      resolve(response.ok);
    }, {once: true});
    dialog.addEventListener('cancel', (event) => event.preventDefault(), {once: true});
  });
}

async function send(path, body) {
  try {
    const response = await fetch('/stagecontrol/api/' + path, {
      method: 'POST',
      headers: {'Content-Type': 'application/json', Authorization: token},
      body: JSON.stringify(body)
    });
    if (response.status === 401) {
      if ($('login').open) return;
      let failed = false;
      while (!await askLogin(failed)) failed = true;
      return send(path, body);
    }
    if (!response.ok) throw new Error((await response.json()).error);
    accept(await response.json());
  } catch (error) {
    $('status').textContent = `That did not work: ${error.message}`;
    $('status').hidden = false;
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
  $('toggle').textContent = state.timer.running ? 'Pause' : 'Start';
  $('takeover').checked = state.takeover;
  if (lengthChanged) $('minutes').value = Math.round(state.timer.duration / 60);
  $('shown').hidden = !state.message;
  $('shown').textContent = `On the stage now: “${state.message}”`;
  tick();
}

function tick() {
  if (!state) return;
  $('time').textContent = StageLink.formatTimer(StageLink.remaining(state));
  $('time').className = StageLink.timerLevel(state);
}

const accept = StageLink.watchState(show, (online) => {
  $('status').textContent = 'No connection to OpenLP';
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
$('takeover').onchange = () => send('state', {takeover: $('takeover').checked});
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
