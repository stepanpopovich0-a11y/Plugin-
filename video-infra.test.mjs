import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'claude-animation-v3-test-'));
process.env.RENDER_RETRIES = '0';
const video = await import('./video.mjs');

test('new jobs persist storyboard and state before rendering starts', () => {
  const storyboard = {
    title: 'Persistence test',
    scenes: [
      { duration: 2, background: 'day', headline: 'Start', actors: [{ kind: 'hero' }] },
      { duration: 2, background: 'night', headline: 'End', actors: [{ kind: 'hero', pose: 'cheer' }] },
    ],
  };
  const id = video.startVideoJob(storyboard);
  const jobFile = path.join(process.env.DATA_DIR, 'jobs', `${id}.json`);
  assert.equal(fs.existsSync(jobFile), true);
  const saved = JSON.parse(fs.readFileSync(jobFile, 'utf8'));
  assert.equal(saved.id, id);
  assert.equal(saved.data.title, storyboard.title);
  assert.ok(['queued', 'rendering'].includes(saved.status));
  assert.equal(saved.totalSeconds, 4);
});
