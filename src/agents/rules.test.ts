import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampRubricScores,
  computeNextDifficulty,
  cosineSimilarity,
  formatAnonymizedStudentCode,
  selectNonRepetitiveQuestion,
  shouldProbeStability,
} from './rules';

test('computeNextDifficulty escalates on strong mechanistic reasoning in adaptive mode', () => {
  const next = computeNextDifficulty({
    currentDifficulty: 'intermediate',
    coherenceScore: 84,
    reasoningDepth: 'mechanistic',
    hasHighSeverityMisconception: false,
    mode: 'adaptive',
  });
  assert.equal(next, 'advanced');
});

test('computeNextDifficulty steps down on high-severity misconception', () => {
  const next = computeNextDifficulty({
    currentDifficulty: 'advanced',
    coherenceScore: 60,
    reasoningDepth: 'surface',
    hasHighSeverityMisconception: true,
    mode: 'adaptive',
  });
  assert.equal(next, 'intermediate');
});

test('computeNextDifficulty keeps difficulty static in fixed baseline mode', () => {
  const next = computeNextDifficulty({
    currentDifficulty: 'foundational',
    coherenceScore: 95,
    reasoningDepth: 'transfer',
    hasHighSeverityMisconception: false,
    mode: 'fixed',
  });
  assert.equal(next, 'foundational');
});

test('shouldProbeStability triggers only on adaptive even turns with prior concepts', () => {
  assert.equal(
    shouldProbeStability({
      turnCount: 2,
      mode: 'adaptive',
      previouslyTestedConceptsCount: 2,
      coherenceScore: 72,
    }),
    true,
  );
  assert.equal(
    shouldProbeStability({
      turnCount: 2,
      mode: 'fixed',
      previouslyTestedConceptsCount: 2,
      coherenceScore: 72,
    }),
    false,
  );
});

test('clampRubricScores enforces 0-25 bounds per criterion and sums to totalScore', () => {
  const res = clampRubricScores({
    conceptualScore: 30,
    logicalScore: -5,
    technicalScore: 18.6,
    problemSolvingScore: 22,
  });
  assert.equal(res.conceptualScore, 25);
  assert.equal(res.logicalScore, 0);
  assert.equal(res.technicalScore, 19);
  assert.equal(res.problemSolvingScore, 22);
  assert.equal(res.totalScore, 66);
});

test('cosineSimilarity computes expected orthogonal and identical vector scores', () => {
  assert.equal(cosineSimilarity([1, 0], [0, 1]), 0);
  assert.ok(Math.abs(cosineSimilarity([1, 2], [1, 2]) - 1) < 1e-6);
});

test('selectNonRepetitiveQuestion skips already asked prompts', () => {
  const bank = [
    { prompt: 'Question A', difficultyLevel: 'foundational' },
    { prompt: 'Question B', difficultyLevel: 'intermediate' },
  ];
  const picked = selectNonRepetitiveQuestion(bank, ['question a'], 'intermediate');
  assert.equal(picked?.prompt, 'Question B');
});

test('formatAnonymizedStudentCode formats deterministic research IDs', () => {
  assert.equal(formatAnonymizedStudentCode(14), 'ANON-VM-0014');
});
