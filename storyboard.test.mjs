import test from 'node:test';
import assert from 'node:assert/strict';
import { validate } from './storyboard.mjs';

const legacy = {
  title: 'Legacy story',
  scenes: [
    { duration: 4, background: 'day', headline: 'Начало', actors: [{ kind: 'hero', x: 50 }] },
    { duration: 4, background: 'night', headline: 'Финал', actors: [{ kind: 'hero', x: 50, pose: 'cheer' }] },
  ],
};

test('legacy storyboard remains valid without new optional fields', () => {
  const result = validate(legacy);
  assert.equal(result.ok, true);
  assert.equal(result.total, 8);
});

test('new locations and character continuity profile are accepted', () => {
  const result = validate({
    title: 'Continuity',
    characters: [{ id: 'max', color: '#2455cc', hair: '#241b18', cape: false }],
    scenes: [
      { duration: 4, background: 'park', headline: 'Сцена 1', camera: { motion: 'push-in' }, actors: [{ kind: 'hero', characterId: 'max', x: 50 }] },
      { duration: 4, background: 'interior', headline: 'Сцена 2', actors: [{ kind: 'hero', characterId: 'max', x: 50, pose: 'point' }] },
    ],
  });
  assert.equal(result.ok, true);
  assert.equal(result.total, 8);
});

test('unknown character references are rejected', () => {
  const result = validate({ title: 'Broken', scenes: [
    { duration: 4, background: 'space', headline: 'A', actors: [{ kind: 'hero', characterId: 'missing' }] },
    { duration: 4, background: 'beach', headline: 'B', actors: [{ kind: 'hero' }] },
  ] });
  assert.equal(result.ok, false);
  assert.match(result.errors.join(' '), /отсутствует в characters/);
});

test('changing a locked character look between scenes produces a warning', () => {
  const result = validate({ title: 'Drift', characters: [{ id: 'max', color: '#2455cc' }], scenes: [
    { duration: 4, background: 'day', headline: 'A', actors: [{ kind: 'hero', characterId: 'max', color: '#2455cc' }] },
    { duration: 4, background: 'night', headline: 'B', actors: [{ kind: 'hero', characterId: 'max', color: '#cc2222' }] },
  ] });
  assert.equal(result.ok, true);
  assert.match(result.warnings.join(' '), /изменилось поле color/);
});


test('story-driven custom location metadata is accepted', () => {
  const result = validate({ title: 'Mystery', scenes: [
    { duration: 4, background: 'day', location: { type: 'basement', name: 'Подвал старого дома', description: 'Низкий каменный подвал с трубами и узким окном', props: ['старый стол', 'фонарь', 'ящики'], lighting: 'мерцающая лампа', weather: 'дождь', continuityId: 'old-basement' }, headline: 'ТАЙНА ВНИЗУ', actors: [{ kind: 'hero' }] },
    { duration: 4, background: 'night', location: { type: 'street', name: 'Ночная улица', description: 'Мокрая улица с фонарями', props: ['фонарь', 'лужи'], continuityId: 'night-street' }, headline: 'КТО ТАМ?', actors: [{ kind: 'hero' }] },
  ] });
  assert.equal(result.ok, true);
});

test('same location continuity id warns when the set dressing changes', () => {
  const result = validate({ title: 'Return', scenes: [
    { duration: 4, location: { type: 'apartment', continuityId: 'home', props: ['диван', 'лампа'] }, headline: 'ДОМА', actors: [{ kind: 'hero' }] },
    { duration: 4, location: { type: 'apartment', continuityId: 'home', props: ['трон', 'факелы'] }, headline: 'СНОВА ДОМА', actors: [{ kind: 'hero' }] },
  ] });
  assert.match(result.warnings.join(' '), /локация «home» заметно отличается/);
});

test('new background types work without location object', () => {
  const result = validate({ title: 'New backdrop', scenes: [
    { duration: 4, background: 'castle', headline: 'ЗАМОК', actors: [{ kind: 'hero' }] },
    { duration: 4, background: 'forest', headline: 'ЛЕС', actors: [{ kind: 'hero' }] },
  ] });
  assert.equal(result.ok, true);
});

test('new cinematic effects are accepted', () => {
  const result = validate({ title: 'Atmosphere', scenes: [
    { duration: 4, background: 'street', effects: ['crowd','rain','lightning'], headline: 'НОЧНОЙ ГОРОД', actors: [{ kind: 'hero' }] },
    { duration: 4, background: 'basement', effects: ['dust','spotlight'], headline: 'ТАЙНИК', actors: [{ kind: 'hero', pose: 'shock' }] },
  ] });
  assert.equal(result.ok, true);
});

test('unknown cinematic effects are rejected', () => {
  const result = validate({ title: 'Bad effect', scenes: [
    { duration: 4, effects: ['teleport'], headline: 'A', actors: [{ kind: 'hero' }] },
    { duration: 4, headline: 'B', actors: [{ kind: 'hero' }] },
  ] });
  assert.equal(result.ok, false);
  assert.match(result.errors.join(' '), /effects/);
});
