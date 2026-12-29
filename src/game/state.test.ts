import test from 'node:test';
import assert from 'node:assert/strict';
import {
  claimLandmarkStamp,
  completeActiveMission,
  createRunState,
  cycleCameraMode,
  cycleTimeOfDay,
  startExpressMission,
  tickRunTimers,
} from './state';
import { LANDMARKS } from './worldData';

test('claiming all 24 Pune landmarks triggers victory and awards fare', () => {
  const s = createRunState();
  s.phase = 'playing';
  s.elapsedTime = 42.5;

  for (let i = 0; i < LANDMARKS.length - 1; i++) {
    const claimed = claimLandmarkStamp(s, LANDMARKS[i]);
    assert.equal(claimed, true);
    assert.equal(s.phase, 'playing');
  }

  // Duplicate claim is ignored
  assert.equal(claimLandmarkStamp(s, LANDMARKS[0]), false);

  // Claiming final landmark triggers victory
  assert.equal(claimLandmarkStamp(s, LANDMARKS[LANDMARKS.length - 1]), true);
  assert.equal(s.phase, 'victory');
  assert.equal(s.clearTime, 42.5);
  assert.equal(s.score, LANDMARKS.length * 250);
  assert.equal(s.bestScore, s.score);
});

test('express ride mission starts, scores with combo bonus, and expires cleanly', () => {
  const s = createRunState();
  s.phase = 'playing';

  const m = startExpressMission(s, 0);
  assert.ok(m.timeLimit >= 24);
  assert.ok(s.activeMission !== null);

  const earned = completeActiveMission(s);
  assert.ok(earned > m.baseFare);
  assert.equal(s.ridesCompleted, 1);
  assert.equal(s.combo, 2);
  assert.equal(s.activeMission, null);

  // Start second ride and let it expire
  const m2 = startExpressMission(s, s.currentPickupIndex);
  const res = tickRunTimers(s, m2.timeLimit + 1);
  assert.equal(res.missionExpired, true);
  assert.equal(s.activeMission, null);
  assert.equal(s.combo, 1);
});

test('time of day and camera cycles wrap smoothly', () => {
  assert.equal(cycleTimeOfDay('morning'), 'golden');
  assert.equal(cycleTimeOfDay('golden'), 'twilight');
  assert.equal(cycleTimeOfDay('twilight'), 'morning');

  assert.equal(cycleCameraMode('chase'), 'high');
  assert.equal(cycleCameraMode('high'), 'hood');
  assert.equal(cycleCameraMode('hood'), 'chase');
});
