const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');
const vm = require('node:vm');

const source = fs.readFileSync('js/remote-player.js', 'utf8');
const song = (id, duration) => ({ id, name: id, url: '/' + id, duration });
const track = (type, items, options = {}) => ({ type, items, at: 1000, ...options });

function setup(resolveFile = asset => asset.url) {
  const nodes = [];
  let time = 1000;
  let tick;
  class FakeTarget {
    listeners = new Map();
    addEventListener(event, listener) { this.listeners.set(event, listener); }
    removeEventListener(event) { this.listeners.delete(event); }
    emit(event, details) { this.listeners.get(event)?.(details); }
  }
  class FakeNode extends FakeTarget {
    children = [];
    style = {};
    currentTime = 0;
    duration = NaN;
    paused = true;
    readyState = 0;
    muted = true;
    constructor(tagName) {
      super();
      this.tagName = tagName.toUpperCase();
      nodes.push(this);
    }
    append(child) { child.parent = this; this.children.push(child); }
    remove() {
      if (this.parent) this.parent.children = this.parent.children.filter(child => child !== this);
      this.parent = null;
    }
    setAttribute() {}
    removeAttribute() {}
    getContext() { return null; }
    load() {}
    pause() { this.paused = true; }
    play() { this.paused = false; return Promise.resolve(); }
    set src(value) {
      this.url = value;
      this.readyState = 2;
      this.emit(this.tagName === 'IMG' ? 'load' : 'loadeddata');
    }
  }
  const window = Object.assign(new FakeTarget(), {
    navigator: { onLine: true },
    getComputedStyle: () => ({ position: 'fixed' }),
    setInterval(fn) { tick = fn; return 1; },
    clearInterval() { tick = null; },
    setTimeout() { return 1; },
    clearTimeout() {}
  });
  const document = Object.assign(new FakeTarget(), {
    defaultView: window,
    createElement: tag => new FakeNode(tag)
  });
  const host = new FakeNode('main');
  host.ownerDocument = document;
  vm.runInNewContext(source, { window });
  const player = window.createRemotePlayer(host, resolveFile, () => time);
  return {
    cursor: (...args) => JSON.parse(JSON.stringify(window.remoteCursor(...args))),
    player, nodes, host, window,
    moveTo(value) { time = value; tick?.(); }
  };
}

const flush = () => new Promise(resolve => setImmediate(resolve));

test('cursor anchors multi-item loops and finite ends, including paused channels', () => {
  const { cursor } = setup();
  const items = [song('a', 3), song('b', 7), song('c', 12)];
  assert.deepEqual(cursor(track('music', items, { loop: 'all', index: 1, position: 2 }), 36000),
    { index: 2, position: 8, ended: false });
  assert.deepEqual(cursor(track('music', items, { index: 1, position: 2 }), 36000),
    { index: 2, position: 12, ended: true });
  assert.deepEqual(cursor(track('music', items, { loop: 'one', index: 1, position: 6, paused: true }), 36000),
    { index: 1, position: 6, ended: false });
  assert.deepEqual(cursor(track('slide', items, { index: 2, interval: 2 }), 5000),
    { index: 1, position: 0, ended: false });
  assert.deepEqual(cursor(track('image', items, { index: 1 }), 36000),
    { index: 1, position: 0, ended: false });
});

test('video ends on its fallback and music resumes against the video completion time', () => {
  const { player, moveTo } = setup();
  const visual = track('video', [song('video', 5), song('another-video', 5)], {
    at: 3000, end: 'back', policy: 'pause',
    fallback: track('slide', [song('slide-one'), song('slide-two')], { interval: 2 })
  });
  const music = track('music', [song('music', 60)]);
  moveTo(6000);
  player.apply({ rev: 1, visual, music }, true);
  assert.equal(player.status().musicPosition, 2);
  assert.equal(player.status().musicPaused, true);
  moveTo(11000);
  assert.equal(player.status().type, 'slide');
  assert.equal(player.status().index, 1);
  assert.equal(player.status().position, 1);
  assert.equal(player.status().musicPosition, 5);
  assert.equal(player.status().musicPaused, false);
  player.destroy();
});

test('next-video end action advances clips and holds the final frame', () => {
  const { player, moveTo } = setup();
  const visual = track('video', [song('first', 5), song('second', 4)], { end: 'next' });
  player.apply({ rev: 1, visual });
  moveTo(7000);
  assert.equal(player.status().index, 1);
  assert.equal(player.status().position, 1);
  moveTo(14000);
  assert.equal(player.status().type, 'video');
  assert.equal(player.status().visualEnded, true);
  assert.equal(player.status().position, 4);
  player.destroy();
});

test('stale file resolutions and stale revisions never replace the selected layer', async () => {
  const pending = new Map();
  const { player, host, nodes } = setup(asset => new Promise(resolve => pending.set(asset.id, resolve)));
  player.apply({ rev: 1, visual: track('image', [song('old')]), music: null });
  await flush();
  player.apply({ rev: 2, visual: track('image', [song('new')]), music: null });
  await flush();
  pending.get('new')('/new');
  await flush();
  pending.get('old')('/old');
  await flush();
  player.apply({ rev: 1, visual: track('black', []), music: null });
  assert.equal(player.status().rev, 2);
  assert.equal(player.status().loading, false);
  assert.equal(nodes.find(node => node.tagName === 'IMG').url, undefined);
  assert.equal(host.children[0].children.length, 1);
  player.destroy();
  assert.equal(host.children.length, 0);
});

test('offline arrow navigation restores state on reconnect and local mute honors speaker assignment', async () => {
  const { player, window, nodes } = setup();
  const key = value => window.emit('keydown', { key: value, preventDefault() {} });
  player.apply({
    rev: 1,
    visual: track('slide', [song('first'), song('second')]),
    music: track('music', [song('music', 60)])
  }, false);
  await flush();
  key('ArrowRight');
  assert.equal(player.status().index, 0);
  player.setConnected(false);
  key('ArrowRight');
  assert.equal(player.status().index, 1);
  player.setConnected(true);
  assert.equal(player.status().index, 0);
  key('m');
  player.unlockAudio();
  assert.equal(player.status().muted, true);
  const audio = nodes.find(node => node.tagName === 'AUDIO');
  assert.equal(audio.muted, true);
  player.destroy();
});

test('reconnect retries a failed file while preserving the displayed photo', async () => {
  let failed = true;
  const { player, host } = setup(asset => {
    if (failed && asset.id === 'second') throw Error('offline');
    return asset.url;
  });
  player.apply({ rev: 1, visual: track('image', [song('first')]) });
  await flush();
  player.apply({ rev: 2, visual: track('image', [song('second')]) });
  await flush();
  assert.equal(player.status().visualError, 'second');
  assert.equal(host.children[0].children.length, 1);
  assert.equal(host.children[0].children[0].children.at(-1).url, '/first');
  failed = false;
  player.setConnected(false);
  player.setConnected(true);
  await flush();
  assert.equal(player.status().error, '');
  assert.equal(host.children[0].children[0].children.at(-1).url, '/second');
  player.destroy();
});
