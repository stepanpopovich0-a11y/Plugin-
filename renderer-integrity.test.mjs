import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';

test('Canvas renderer source remains byte-identical to v2.3.0', () => {
  const source = fs.readFileSync(new URL('./renderer.cjs', import.meta.url));
  const hash = createHash('sha256').update(source).digest('hex');
  assert.equal(hash, 'fdce842877fefe690c7d8d684f0d5b3d6910b0d06fbe056644dced5d3edef784');
});
