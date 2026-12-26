import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deviceProfiles } from '../src/devices/index.ts';
import { addSong, cueMessages, cueProblem, describeCue, isShow, moveSong, removeSong, sanitizeShow, songBatches, stepSong } from '../src/setlist/show.ts';

const profiles = deviceProfiles();

const qcCue = { deviceId: 'qc-mini', channel: 1, preset: 5, setlist: 2, scene: 2 };
const fm9Cue = { deviceId: 'fractal-fm9', channel: 3, preset: 130, scene: 4 };
const song = (id, cues = [qcCue]) => ({ id, title: `Song ${id}`, cues });
const show = { name: 'Friday', songs: [song('a'), song('b'), song('c')] };

test('QC cue sends preset (CC0, CC32, PC) then scene', () => {
  assert.deepEqual(cueMessages(profiles, qcCue), [
    [0xb0, 0, 0],
    [0xb0, 32, 2],
    [0xc0, 5],
    [0xb0, 43, 2],
  ]);
});

test('cue without scene sends only the preset', () => {
  const { scene, ...noScene } = qcCue;
  assert.equal(cueMessages(profiles, noScene).length, 3);
});

test('cue without setlist uses the profile initial setlist', () => {
  const { setlist, ...noSetlist } = qcCue;
  assert.deepEqual(cueMessages(profiles, noSetlist)[1], [0xb0, 32, 1]);
});

test('cue uses its own channel', () => {
  const messages = cueMessages(profiles, fm9Cue);
  assert.ok(messages.every((m) => (m[0] & 0x0f) === 2));
});

test('cue for an unknown device throws instead of sending to the wrong one', () => {
  assert.throws(() => cueMessages(profiles, { ...qcCue, deviceId: 'nope' }), /unknown device/);
});

test('scene on a device without scenes throws', () => {
  const tonex = profiles.find((p) => p.scenes == null);
  assert.ok(tonex, 'need a profile without scenes');
  assert.throws(() => cueMessages(profiles, { deviceId: tonex.id, channel: 1, preset: 0, scene: 0 }), /no scenes/);
});

test('song groups messages by device and channel, in cue order', () => {
  const { batches, problems } = songBatches(profiles, song('x', [qcCue, fm9Cue]));
  assert.deepEqual(problems, []);
  assert.deepEqual(
    batches.map((g) => [g.deviceId, g.channel]),
    [['qc-mini', 1], ['fractal-fm9', 3]],
  );
  assert.equal(batches[0].messages.length, 4);
});

test('cueProblem reports out-of-range values for the current device template', () => {
  assert.equal(cueProblem(profiles, qcCue), null);
  assert.match(cueProblem(profiles, { ...qcCue, deviceId: 'gone' }), /장비/);
  assert.match(cueProblem(profiles, { ...qcCue, preset: 256 }), /프리셋/);
  assert.match(cueProblem(profiles, { ...qcCue, scene: 8 }), /씬/);
  assert.match(cueProblem(profiles, { ...qcCue, setlist: 13 }), /세트리스트/);
});

test('songBatches skips broken cues but still sends the good ones', () => {
  const broken = { ...fm9Cue, preset: 99999 };
  const { batches, problems } = songBatches(profiles, song('x', [qcCue, broken]));
  assert.deepEqual(batches.map((b) => b.deviceId), ['qc-mini']);
  assert.equal(problems.length, 1);
  assert.equal(problems[0].cue, broken);
});

test('stepSong clamps at both ends', () => {
  assert.equal(stepSong(show, 0, -1), 0);
  assert.equal(stepSong(show, 0, 1), 1);
  assert.equal(stepSong(show, 2, 1), 2);
  assert.equal(stepSong({ name: 'empty', songs: [] }, 0, 1), 0);
});

test('editing helpers return new shows and leave the original alone', () => {
  const added = addSong(show, song('d'));
  assert.equal(added.songs.length, 4);
  assert.equal(show.songs.length, 3);

  assert.deepEqual(moveSong(show, 0, 2).songs.map((s) => s.id), ['b', 'c', 'a']);
  assert.deepEqual(moveSong(show, 0, 9).songs.map((s) => s.id), ['a', 'b', 'c']);
  assert.deepEqual(removeSong(show, 'b').songs.map((s) => s.id), ['a', 'c']);
  assert.deepEqual(show.songs.map((s) => s.id), ['a', 'b', 'c']);
});

test('isShow accepts a valid show and rejects broken stored data', () => {
  assert.equal(isShow(show), true);
  assert.equal(isShow(null), false);
  assert.equal(isShow({ name: 'x', songs: 'nope' }), false);
  assert.equal(isShow({ name: 'x', songs: [{ id: 'a', title: 'A', cues: [{ ...qcCue, channel: 17 }] }] }), false);
  assert.equal(isShow({ name: 'x', songs: [{ id: 'a', title: 'A', cues: [{ ...qcCue, preset: -1 }] }] }), false);
  assert.equal(isShow({ name: 'x', songs: [song('a'), song('a')] }), false, 'duplicate song ids');
});

test('describeCue uses the device template labels', () => {
  assert.equal(describeCue(profiles, qcCue), 'QC · S1 · 2B · 씬 C I');
  assert.equal(describeCue(profiles, { ...qcCue, scene: 5 }), 'QC · S1 · 2B · 씬 B II');
  assert.equal(describeCue(profiles, fm9Cue).endsWith('씬 5'), true);
  assert.equal(describeCue(profiles, { deviceId: 'qc-mini', channel: 1, preset: 0 }), 'QC · MY · 1A');
  assert.equal(describeCue(profiles, { ...qcCue, deviceId: 'gone' }), 'gone · 장비 없음');
});

test('sanitizeShow keeps the good songs and cues instead of wiping the show', () => {
  const stored = {
    name: 'Friday',
    songs: [
      { id: 'a', title: 'A', cues: [qcCue, { ...qcCue, channel: 0 }] },
      { id: 'b', title: 42, cues: [] },
      { id: 'a', title: 'dup', cues: [] },
      { id: 'c', title: 'C', cues: 'nope' },
    ],
  };
  const show = sanitizeShow(stored);
  assert.deepEqual(show.songs.map((s) => s.id), ['a', 'c']);
  assert.deepEqual(show.songs[0].cues, [qcCue]);
  assert.deepEqual(show.songs[1].cues, []);
  assert.equal(sanitizeShow(null).songs.length, 0);
  assert.equal(sanitizeShow({ songs: [] }).name, '공연');
});

test('a song with no cues yields no batches and no problems (caller reports "empty")', () => {
  assert.deepEqual(songBatches(profiles, song('x', [])), { batches: [], problems: [] });
});

test('a template that throws becomes a problem instead of an uncaught error', () => {
  const boom = {
    ...profiles[0],
    id: 'boom',
    presets: { ...profiles[0].presets, messages: () => { throw new Error('native said no'); } },
  };
  const { batches, problems } = songBatches([...profiles, boom], song('x', [{ deviceId: 'boom', channel: 1, preset: 0 }, qcCue]));
  assert.deepEqual(batches.map((b) => b.deviceId), ['qc-mini']);
  assert.match(problems[0].message, /native said no/);
});

test('two cues for the same device and channel merge in cue order', () => {
  const second = { deviceId: 'qc-mini', channel: 1, preset: 130, setlist: 3 };
  const { batches } = songBatches(profiles, song('x', [qcCue, fm9Cue, second]));
  assert.deepEqual(batches.map((b) => b.deviceId), ['qc-mini', 'fractal-fm9']);
  assert.deepEqual(batches[0].messages, [
    [0xb0, 0, 0], [0xb0, 32, 2], [0xc0, 5], [0xb0, 43, 2],
    [0xb0, 0, 1], [0xb0, 32, 3], [0xc0, 2],
  ]);
});

test('QC scene CC always follows the preset PC on the same port', () => {
  const messages = cueMessages(profiles, qcCue);
  assert.equal(messages.findIndex((m) => (m[0] & 0xf0) === 0xc0), messages.length - 2);
  assert.deepEqual(messages.at(-1), [0xb0, 43, 2]);
});

test('isShow rejects arrays, NaN, fractions and empty titles', () => {
  const withCue = (cue) => ({ name: 'x', songs: [{ id: 'a', title: 'A', cues: [cue] }] });
  assert.equal(isShow([]), false);
  assert.equal(isShow({ name: 'x', songs: [[]] }), false);
  assert.equal(isShow(withCue({ ...qcCue, preset: NaN })), false);
  assert.equal(isShow(withCue({ ...qcCue, preset: 1.5 })), false);
  assert.equal(isShow(withCue([1, 2])), false);
  assert.equal(isShow({ name: 'x', songs: [{ id: 'a', title: '  ', cues: [] }] }), false);
});

test('sanitizeShow drops empty titles and caps sizes', () => {
  const many = Array.from({ length: 2000 }, (_, i) => song(`s${i}`, []));
  assert.equal(sanitizeShow({ name: 'x', songs: many }).songs.length, 500);
  assert.equal(sanitizeShow({ name: 'x', songs: [{ id: 'a', title: '', cues: [] }] }).songs.length, 0);
  assert.equal(sanitizeShow({ name: 'x', songs: [song('a', Array(40).fill(qcCue))] }).songs[0].cues.length, 16);
});

test('stepSong and moveSong ignore out-of-range input', () => {
  assert.equal(stepSong(show, 5, 0), 2);
  assert.equal(stepSong(show, -3, 0), 0);
  assert.equal(moveSong(show, -1, 0), show);
  assert.equal(moveSong(show, 1, 1), show);
});
