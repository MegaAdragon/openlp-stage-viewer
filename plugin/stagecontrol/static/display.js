// SPDX-FileCopyrightText: 2026 Dominik Zipperle
// SPDX-License-Identifier: GPL-3.0-or-later
'use strict';

const $ = (id) => document.getElementById(id);
// ?view=song (or speaker, clock, timer) keeps one screen on that view, whatever the operator picks.
const pinned = new URLSearchParams(location.search).get('view');

let state = null;     // the operator's choice
let item = null;      // the live OpenLP item with all its slides
let slide = 0;        // index of the live slide
let notes = '';       // the live item's notes from the service
let nextTitle = '';   // title of the next item in the service
let twelveHour = false;
let hidden = false;   // the audience screen is blanked in OpenLP
let live = {};        // the last live state OpenLP sent

/* ---------- OpenLP content ---------- */

// Lyrics can carry OpenLP formatting tags such as {it} and chords such as [Am7].
function plain(text) {
  return (text || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/\{\/?[\w-]+\}/g, '')
    .replace(/\[[A-H][#b]?(?:m|maj|min|sus|add|dim|aug|\d)*(?:\/[A-H][#b]?)?\]/g, '')
    .trim();
}

let loadNumber = 0;
async function loadItem() {
  const number = ++loadNumber;
  try {
    const get = async (path) => {
      const response = await fetch(path, {cache: 'no-store'});
      if (!response.ok) throw new Error(response.status);
      return response.json();
    };
    const [liveItem, service] = await Promise.all([get('/api/v2/controller/live-items'), get('/api/v2/service/items')]);
    if (number !== loadNumber) return;  // a newer load has started
    item = liveItem.slides && liveItem.slides.length ? liveItem : null;
    const position = service.findIndex((entry) => entry.selected);
    // OpenLP drops the notes of a PDF when it goes live, but the service still has them.
    notes = position >= 0 && service[position].notes || (item && item.notes) || '';
    nextTitle = position >= 0 && service[position + 1] ? service[position + 1].title : '';
    render();
  } catch (error) {
    // OpenLP can be between two items. Try again unless something newer has started.
    setTimeout(() => { if (number === loadNumber) loadItem(); }, 1000);
  }
}

function onLive(message) {
  const next = message.results;
  const changed = next.item !== live.item || next.service !== live.service;
  live = next;
  slide = Number(next.slide) || 0;
  twelveHour = next.twelve;
  hidden = Boolean(next.blank || next.theme || next.display);
  if (changed) loadItem();
  else render();
}

/* ---------- Drawing ---------- */

// Uses the largest font size at which the text still fits its box.
function fit(box, text, largest) {
  const inner = box.firstElementChild;
  inner.textContent = text;
  if (!text || !box.clientHeight) return;
  const style = getComputedStyle(box);
  const height = box.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
  let low = 10;
  let high = Math.max(low, Math.floor(innerHeight * largest));
  while (low < high) {
    const size = Math.ceil((low + high) / 2);
    inner.style.fontSize = size + 'px';
    if (inner.offsetHeight <= height && inner.scrollWidth <= box.clientWidth) low = size;
    else high = size - 1;
  }
  inner.style.fontSize = low + 'px';
}

function chooseView() {
  let view = pinned || (state && state.view) || 'auto';
  if (view === 'auto') view = !item ? 'clock' : item.name === 'songs' ? 'song' : 'speaker';
  return $(view) && $(view).classList.contains('view') ? view : 'clock';
}

function drawOrder(view) {
  const order = $('order');
  order.replaceChildren();
  if (view !== 'song' || !item) return;
  let previous = null;
  let current = null;
  item.slides.forEach((entry, index) => {
    // A verse can be split over several slides, so only a new tag starts a new entry.
    if (entry.tag !== previous) {
      current = document.createElement('span');
      current.textContent = entry.tag;
      order.append(current);
      previous = entry.tag;
    }
    if (index === slide) current.className = 'current';
  });
  const active = order.querySelector('.current');
  if (active) order.scrollLeft = active.offsetLeft - order.clientWidth / 2;
}

function drawSong() {
  const slides = item ? item.slides : [];
  const now = slides[slide];
  fit($('song-now'), now ? plain(now.text) || now.title : '', 0.14);
  // Upcoming lyrics are never larger than the current ones.
  const comingSize = now ? Math.min(0.08, 0.85 * parseFloat($('song-now').firstElementChild.style.fontSize) / innerHeight) : 0.08;
  // After the last slide comes the title of the next item in the service.
  const coming = slides.slice(slide + 1, slide + 3).map((entry) => [entry.tag, plain(entry.text) || entry.title]);
  if (coming.length < 2 && nextTitle) coming.push(['', TEXT.next_item.replace('{title}', () => nextTitle)]);
  ['song-next', 'song-after'].forEach((id, index) => {
    const [tag, text] = coming[index] || ['', ''];
    $(id).previousElementSibling.textContent = tag;
    fit($(id), text, comingSize);
  });
}

// Shows OpenLP's small preview at once and swaps in the sharp image when it has loaded.
// Presentations that OpenLP does not turn into images only have the preview.
function showImage(image, entry) {
  const address = `/stagecontrol/api/slide/${encodeURIComponent(item.id)}/${item.slides.indexOf(entry)}`;
  // The item is loaded again after every change to the service. The same picture must not turn blurry again then.
  const shown = address + entry.img;
  if (image.shown === shown) return;
  image.shown = shown;
  image.src = entry.img;
  const sharp = new Image();
  sharp.onload = () => { if (image.shown === shown) image.src = sharp.src; };
  sharp.src = address;
}

function drawSlide(box, entry, fallback, largest) {
  const image = box.querySelector('img');
  const text = box.querySelector('.fit');
  const hasImage = Boolean(entry && entry.img);
  image.hidden = !hasImage;
  text.hidden = hasImage;
  if (hasImage) {
    showImage(image, entry);
  } else {
    fit(text, entry ? plain(entry.text) || entry.title : fallback, largest);
  }
}

function drawSpeaker() {
  const slides = item ? item.slides : [];
  const now = slides[slide];
  drawSlide($('speaker-now'), now, '', 0.12);
  drawSlide($('speaker-next'), slides[slide + 1], nextTitle || TEXT.nothing_next, 0.06);
  drawSlide($('speaker-after'), slides[slide + 2], '', 0.06);
  fit($('speaker-notes'), now ? plain(now.slide_notes) || plain(notes) : '', 0.05);
}

let shownView = null;
function render() {
  const view = chooseView();
  shownView = view;
  document.querySelectorAll('.view').forEach((element) => { element.hidden = element.id !== view; });
  $('bar').hidden = view !== 'song';  // the speaker view has its own clock, to leave more room for the slide
  document.querySelectorAll('.blanked').forEach((element) => { element.hidden = !hidden; });
  const message = state && view !== 'blank' ? state.message : '';
  $('message').textContent = message;
  $('message').hidden = !message;
  $('song-notes').textContent = plain(notes).split(/\s*\n\s*/).join(' · ');
  $('song-notes').hidden = !notes;
  const total = item ? item.slides.length : 0;
  document.querySelectorAll('.count').forEach((element) => {
    element.textContent = `${slide + 1}/${total}`;
    element.hidden = total < 2;
  });
  tick();  // the bar must have its final size before text is fitted
  drawOrder(view);
  if (view === 'song') drawSong();
  if (view === 'speaker') drawSpeaker();
}

function clockText(seconds) {
  const now = new Date();
  const hours = twelveHour ? now.getHours() % 12 || 12 : now.getHours();
  const parts = [hours, String(now.getMinutes()).padStart(2, '0')];
  if (seconds) parts.push(String(now.getSeconds()).padStart(2, '0'));
  return parts.join(':');
}

function tick() {
  $('bar-clock').textContent = clockText(false);
  $('big-clock').textContent = clockText(false);
  $('speaker-clock').textContent = clockText(false);
  $('timer-clock').textContent = clockText(false);
  if (!state) return;
  const text = StageLink.formatTimer(StageLink.remaining(state));
  const level = StageLink.timerLevel(state);
  // The speaker and clock views have a larger timer of their own.
  $('bar-timer').hidden = !state.timer.running || shownView !== 'song';
  $('bar-timer').textContent = text;
  $('bar-timer').className = level;
  $('big-timer').textContent = text;
  const long = text.length > 6 ? ' long' : '';
  $('big-timer').className = `huge ${level}${text.length > 5 ? ' long' : ''}`;
  document.querySelectorAll('.side-timer').forEach((element) => {
    element.hidden = !state.timer.running;
    element.textContent = text;
    element.className = `side-timer ${level}${long}`;
  });
}

/* ---------- Start ---------- */

let offlineSince = null;
StageLink.watchState(
  (next) => {
    const same = state && state.boot === next.boot && state.revision === next.revision;
    state = next;
    if (!same) render();
  },
  (online) => {
    if (online) offlineSince = null;
    else offlineSince = offlineSince || Date.now();
    $('offline').hidden = !offlineSince || Date.now() - offlineSince < 4000;
  }
);
StageLink.openSocket('/', onLive);
setInterval(tick, 200);
addEventListener('resize', render);
render();
// Keeps a tablet or phone awake where the browser allows it (it needs HTTPS or localhost).
if (navigator.wakeLock) navigator.wakeLock.request('screen').catch(() => {});
