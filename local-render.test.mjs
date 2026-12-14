import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'claude-local-test-'));
process.env.DATA_DIR = dir;
const video = await import('./video.mjs');

test('LOCAL job is isolated from server render queue and is claimed by companion', () => {
  video.saveLocalDeviceProfile({ model: 'Test device', processor: 'Test CPU', ramTotalMb: 4096, ramAvailableMb: 2048, storageFreeMb: 10000, os: 'TestOS', osVersion: '1' });
  const id = video.createLocalJob({ title: 'Local test', scenes: [{ duration: 2, actors: [], headline: 'Test' }] });
  assert.equal(video.getJob(id).status, 'waiting_for_local_device');
  assert.equal(video.getJob(id).mode, 'local');
  const task = video.claimLocalJob();
  assert.equal(task.job.id, id);
  assert.equal(task.job.status, 'preparing_local');
  assert.equal(task.settings.width, 1080);
  assert.equal(video.claimLocalJob(), null);
  video.updateLocalJob(id, { status: 'rendering_local', progress: 0.5 });
  assert.equal(video.getJob(id).status, 'rendering_local');
  assert.equal(video.retryJob(id).ok, false);
});

test('LOCAL retry returns to companion wait state, never server queue', () => {
  const id = video.createLocalJob({ title: 'Retry test', scenes: [{ duration: 2, actors: [], headline: 'Test' }] });
  video.updateLocalJob(id, { status: 'error_local', error: 'test failure' });
  const result = video.retryJob(id);
  assert.equal(result.ok, true);
  assert.equal(result.job.status, 'waiting_for_local_device');
});
