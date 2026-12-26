import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deviceProfiles, findProfile } from '../src/devices/index.ts';
import { INITIAL_INCOMING } from '../src/devices/types.ts';
import { pedalLabel } from '../src/devices/tonex.ts';

const profiles = deviceProfiles();
const get = (id) => findProfile(profiles, id);

test('every profile has unique id and sane counts', () => {
  const ids = profiles.map((p) => p.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const p of profiles) {
    assert.ok(p.presets.count > 0, p.id);
    assert.ok(p.presets.perBank >= 1 && p.presets.perBank <= 4, p.id);
    assert.ok(p.tabs.includes('Preset'), p.id);
    assert.equal(p.tabs.includes('Scene'), p.scenes != null, p.id);
    assert.equal(p.tabs.includes('Stomp'), p.stomps != null, p.id);
  }
});

test('unknown id falls back to the first profile', () => {
  assert.equal(findProfile(profiles, 'nope').id, profiles[0].id);
});

test('Fractal FM9 preset uses CC0 bank of 128 then PC, no CC32', () => {
  const fm9 = get('fractal-fm9');
  assert.deepEqual(fm9.presets.messages(1, 0, 0), [[0xb0, 0, 0], [0xc0, 0]]);
  assert.deepEqual(fm9.presets.messages(1, 511, 0), [[0xb0, 0, 3], [0xc0, 127]]);
  assert.throws(() => fm9.presets.messages(1, 512, 0), RangeError);
});

test('Fractal scene is chosen by CC value with value 0 = scene 1', () => {
  const fm9 = get('fractal-fm9');
  assert.deepEqual(fm9.scenes.message(1, 0), [0xb0, 34, 0]);
  assert.deepEqual(fm9.scenes.message(1, 7), [0xb0, 34, 7]);
  assert.throws(() => fm9.scenes.message(1, 8), RangeError);
});

test('Fractal CC numbers follow the user map', () => {
  const [fm9] = deviceProfiles({ scene: 50, tuner: 60, tap: 61 }).filter((p) => p.id === 'fractal-fm9');
  assert.deepEqual(fm9.scenes.message(2, 3), [0xb1, 50, 3]);
  assert.deepEqual(fm9.tuner(1, true), [0xb0, 60, 127]);
  assert.deepEqual(fm9.tap(1), [0xb0, 61, 127]);
});

test('Fractal AM4 has 104 presets, no bank select and A1..Z4 labels', () => {
  const am4 = get('fractal-am4');
  assert.equal(am4.presets.count, 104);
  assert.deepEqual(am4.presets.messages(1, 103, 0), [[0xc0, 103]]);
  assert.equal(am4.presets.label(0), 'A1');
  assert.equal(am4.presets.label(1), 'A2');
  assert.equal(am4.presets.label(103), 'Z4');
  assert.equal(am4.scenes.count, 4);
});

test('Fractal incoming PC keeps the current 128 bank when no CC0 arrived', () => {
  const fm9 = get('fractal-fm9');
  const { event } = fm9.parse(INITIAL_INCOMING, [0xc0, 5], { channel: 1, setlist: 0, index: 300 });
  assert.deepEqual(event, { kind: 'preset', setlist: 0, index: 261 });
  const scene = fm9.parse(INITIAL_INCOMING, [0xb0, 34, 2], { channel: 1, setlist: 0, index: 0 });
  assert.deepEqual(scene.event, { kind: 'scene', index: 2 });
});

test('ToneX Pedal labels 00A..49C and banks past PC 127', () => {
  const pedal = get('tonex-pedal');
  assert.equal(pedalLabel(0), '00A');
  assert.equal(pedalLabel(3), '01A');
  assert.equal(pedalLabel(149), '49C');
  assert.deepEqual(pedal.presets.messages(1, 2, 0), [[0xb0, 0, 0], [0xc0, 2]]);
  assert.deepEqual(pedal.presets.messages(1, 128, 0), [[0xb0, 0, 1], [0xc0, 0]]);
  assert.throws(() => pedal.presets.messages(1, 150, 0), RangeError);
});

test('ToneX blocks send absolute 127 / 0 on their power CC', () => {
  const pedal = get('tonex-pedal');
  assert.equal(pedal.stomps.latching, true);
  assert.deepEqual(pedal.stomps.short, ['GATE', 'COMP', 'MOD', 'DLY', 'REV']);
  assert.deepEqual(pedal.stomps.message(1, 3, true), [0xb0, 2, 127]);
  assert.deepEqual(pedal.stomps.message(1, 4, false), [0xb0, 75, 0]);
  assert.deepEqual(pedal.tuner(1, true), [0xb0, 9, 127]);
  assert.deepEqual(pedal.tap(1), [0xb0, 10, 127]);
});

test('ToneX ONE+ has 20 presets sent as plain PC', () => {
  const one = get('tonex-one-plus');
  assert.deepEqual(one.presets.messages(1, 19, 0), [[0xc0, 19]]);
  assert.equal(one.presets.label(0), '1');
  assert.throws(() => one.presets.messages(1, 20, 0), RangeError);
});

test('device names pick the right profile', () => {
  const pick = (name) => profiles.find((p) => p.matches(name))?.id;
  assert.equal(pick('Quad Cortex mini'), 'qc-mini');
  assert.equal(pick('FM9'), 'fractal-fm9');
  assert.equal(pick('Axe-Fx III'), 'fractal-axe3');
  assert.equal(pick('TONEX Pedal'), 'tonex-pedal');
  assert.equal(pick('TONEX ONE+'), 'tonex-one-plus');
  assert.equal(pick('WIDI Jack'), undefined);
});

test('QC profile keeps its mode message on tab change', () => {
  const qc = get('qc-mini');
  assert.deepEqual(qc.tabMessage(1, 'Stomp'), [0xb0, 47, 2]);
  assert.equal(get('fractal-fm9').tabMessage, undefined);
});

const ctx = (index = 0) => ({ channel: 1, setlist: 0, index });

test('Fractal incoming: CC0 + PC combine, out-of-range values are ignored', () => {
  const fm9 = get('fractal-fm9');
  const banked = fm9.parse(INITIAL_INCOMING, [0xb0, 0, 3], ctx());
  assert.deepEqual(fm9.parse(banked.state, [0xc0, 127], ctx()).event, { kind: 'preset', setlist: 0, index: 511 });
  const tooHigh = fm9.parse({ bank: 4, setlist: null }, [0xc0, 0], ctx());
  assert.equal(tooHigh.event, null);
  assert.equal(fm9.parse(INITIAL_INCOMING, [0xb0, 34, 100], ctx()).event, null);
  assert.equal(fm9.parse(INITIAL_INCOMING, [0xb1, 34, 1], ctx()).event, null); // 다른 채널
});

test('Fractal scene uses the user CC map when parsing', () => {
  const [fm9] = deviceProfiles({ scene: 50, tuner: 60, tap: 61 }).filter((p) => p.id === 'fractal-fm9');
  assert.deepEqual(fm9.parse(INITIAL_INCOMING, [0xb0, 50, 7], ctx()).event, { kind: 'scene', index: 7 });
  assert.equal(fm9.parse(INITIAL_INCOMING, [0xb0, 34, 2], ctx()).event, null);
});

test('Fractal boundary sends for FM9 511 and Axe-Fx III 1023', () => {
  assert.deepEqual(get('fractal-fm9').presets.messages(1, 511, 0), [[0xb0, 0, 3], [0xc0, 127]]);
  assert.deepEqual(get('fractal-axe3').presets.messages(1, 1023, 0), [[0xb0, 0, 7], [0xc0, 127]]);
});

test('ToneX Pedal incoming PC respects bank and preset count', () => {
  const pedal = get('tonex-pedal');
  assert.deepEqual(pedal.parse(INITIAL_INCOMING, [0xc0, 127], ctx()).event, { kind: 'preset', setlist: 0, index: 127 });
  const banked = pedal.parse(INITIAL_INCOMING, [0xb0, 0, 1], ctx());
  assert.deepEqual(pedal.parse(banked.state, [0xc0, 21], ctx()).event, { kind: 'preset', setlist: 0, index: 149 });
  assert.equal(pedal.parse(banked.state, [0xc0, 22], ctx()).event, null);
  assert.deepEqual(pedal.presets.messages(1, 149, 0), [[0xb0, 0, 1], [0xc0, 21]]);
});

test('ToneX incoming block power CC updates block state', () => {
  const pedal = get('tonex-pedal');
  assert.deepEqual(pedal.parse(INITIAL_INCOMING, [0xb0, 75, 127], ctx()).event, { kind: 'stomp', index: 4, on: true });
  assert.deepEqual(pedal.parse(INITIAL_INCOMING, [0xb0, 14, 0], ctx()).event, { kind: 'stomp', index: 0, on: false });
  assert.equal(pedal.parse(INITIAL_INCOMING, [0xb0, 102, 64], ctx()).event, null); // Gain 은 블록이 아님
});

test('ToneX rejects out-of-range block and ONE without plus still maps to ONE+', () => {
  assert.throws(() => get('tonex-pedal').stomps.message(1, 5, true), RangeError);
  assert.equal(profiles.find((p) => p.matches('TONEX ONE'))?.id, 'tonex-one-plus');
});
