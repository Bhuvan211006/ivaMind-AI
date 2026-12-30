import test from 'node:test';
import assert from 'node:assert/strict';
import { workflowEventBus, type WorkflowStreamEvent } from './workflowEventBus.ts';

test('workflowEventBus broadcasts events to subscribers and buffers by sessionId', () => {
  const received: WorkflowStreamEvent[] = [];
  const unsubscribe = workflowEventBus.subscribe((ev) => {
    received.push(ev);
  });

  const emitted = workflowEventBus.emitEvent({
    type: 'turn_started',
    sessionId: 9991,
    turnIndex: 2,
    phase: 'turn',
    topicName: 'Recursion',
    mode: 'adaptive',
    currentDifficulty: 'intermediate',
  });

  unsubscribe();

  assert.ok(emitted.eventId.startsWith('wf-'));
  assert.equal(received.length, 1);
  assert.equal(received[0].sessionId, 9991);

  const sessionEvents = workflowEventBus.getRecentEvents(9991);
  assert.ok(sessionEvents.some((ev) => ev.eventId === emitted.eventId));
});
