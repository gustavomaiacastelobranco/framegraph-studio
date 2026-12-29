import {test} from 'node:test';
import assert from 'node:assert/strict';
import {poseAt} from '../src/pose.mjs';

test('frame transforms are identical when evaluated out of order', () => {
  const first = poseAt(57, 24);
  poseAt(119, 24);
  assert.deepEqual(poseAt(57, 24), first);
});
test('equal elapsed times at different frame rates have the same transform', () => {
  assert.deepEqual(poseAt(24, 24), poseAt(30, 30));
});
test('frame transforms change during the scene and remain finite', () => {
  assert.notDeepEqual(poseAt(0, 24), poseAt(60, 24));
  assert.ok(Object.values(poseAt(119, 24)).every(Number.isFinite));
});
