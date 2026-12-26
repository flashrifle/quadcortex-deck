import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as midi from '../src/devices/quadCortex.ts';

test('scene / footswitch / mode / tuner', () => {
  assert.deepEqual(midi.scene(1, 7), [0xb0, 43, 7]);
  assert.deepEqual(midi.footswitch(1, 0), [0xb0, 35, 127]);
  assert.deepEqual(midi.mode(2, 'Stomp'), [0xb1, 47, 2]);
  assert.deepEqual(midi.tuner(1, false), [0xb0, 45, 0]);
});

test('preset 129 (33A), setlist 5', () => {
  assert.deepEqual(midi.preset(1, 5, 128), [[0xb0, 0, 1], [0xb0, 32, 5], [0xc0, 0]]);
  assert.equal(midi.presetLabel(128), '33A');
});

test('channel 1 and 16 map to status nibble 0 and 15', () => {
  assert.deepEqual(midi.scene(1, 0), [0xb0, 43, 0]);
  assert.deepEqual(midi.scene(16, 0), [0xbf, 43, 0]);
  assert.deepEqual(midi.preset(16, 0, 0)[2], [0xcf, 0]);
});

test('every mode, tuner on and tap tempo', () => {
  assert.deepEqual(
    midi.MODES.map((m) => midi.mode(1, m)[2]),
    [0, 1, 2],
  );
  assert.deepEqual(midi.tuner(1, true), [0xb0, 45, 127]);
  assert.deepEqual(midi.tapTempo(1), [0xb0, 44, 127]);
});

test('footswitches A..H use CC 35..42', () => {
  assert.deepEqual(
    [0, 1, 2, 3, 4, 5, 6, 7].map((i) => midi.footswitch(1, i)[1]),
    [35, 36, 37, 38, 39, 40, 41, 42],
  );
});

test('preset boundaries split into banks of 128', () => {
  assert.deepEqual(midi.preset(1, 0, 0), [[0xb0, 0, 0], [0xb0, 32, 0], [0xc0, 0]]);
  assert.deepEqual(midi.preset(1, 0, 127), [[0xb0, 0, 0], [0xb0, 32, 0], [0xc0, 127]]);
  assert.deepEqual(midi.preset(1, 12, 255), [[0xb0, 0, 1], [0xb0, 32, 12], [0xc0, 127]]);
});

test('preset labels at the edges', () => {
  assert.equal(midi.presetLabel(0), '1A');
  assert.equal(midi.presetLabel(3), '1D');
  assert.equal(midi.presetLabel(4), '2A');
  assert.equal(midi.presetLabel(255), '64D');
});

test('rejects out-of-range input instead of sending a corrupt byte', () => {
  assert.throws(() => midi.scene(0, 0), RangeError); // channel 0 would become 0xFF (System Reset)
  assert.throws(() => midi.scene(17, 0), RangeError);
  assert.throws(() => midi.scene(1, 8), RangeError);
  assert.throws(() => midi.footswitch(1, 8), RangeError);
  assert.throws(() => midi.preset(1, 13, 0), RangeError);
  assert.throws(() => midi.preset(1, 0, 256), RangeError);
  assert.throws(() => midi.preset(1, 0, -1), RangeError);
  assert.throws(() => midi.preset(1, 0, 1.5), RangeError);
});

test('setlist names follow QC order', () => {
  assert.equal(midi.setlistName(0), 'Factory');
  assert.equal(midi.setlistName(1), 'My Presets');
  assert.equal(midi.setlistName(2), 'Setlist 1');
  assert.equal(midi.setlistShort(12), 'S11');
});

const feed = (messages, channel = 1, currentSetlist = 1) =>
  messages.reduce(
    (acc, bytes) => {
      const { state, event } = midi.parseIncoming(acc.state, bytes, channel, currentSetlist);
      return { state, events: event ? [...acc.events, event] : acc.events };
    },
    { state: midi.INITIAL_INCOMING, events: [] },
  ).events;

test('incoming preset combines CC0, CC32 and PC', () => {
  assert.deepEqual(feed([[0xb0, 0, 1], [0xb0, 32, 0], [0xc0, 5]]), [{ kind: 'preset', setlist: 0, index: 133 }]);
});

test('incoming PC without CC32 keeps the current setlist', () => {
  assert.deepEqual(feed([[0xc0, 2]], 1, 3), [{ kind: 'preset', setlist: 3, index: 2 }]);
});

test('bank state resets after a PC', () => {
  assert.deepEqual(feed([[0xb0, 0, 1], [0xc0, 0], [0xc0, 1]]), [
    { kind: 'preset', setlist: 1, index: 128 },
    { kind: 'preset', setlist: 1, index: 1 },
  ]);
});

test('incoming scene, mode and tuner', () => {
  assert.deepEqual(feed([[0xb0, 43, 3], [0xb0, 47, 2], [0xb0, 45, 127], [0xb0, 45, 0]]), [
    { kind: 'scene', index: 3 },
    { kind: 'mode', mode: 'Stomp' },
    { kind: 'tuner', open: true },
    { kind: 'tuner', open: false },
  ]);
});

test('ignores other channels and unknown values', () => {
  assert.deepEqual(feed([[0xb1, 43, 3], [0xb0, 47, 9], [0xb0, 43, 8], [0xb0, 7, 100]]), []);
});
