import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AGENT_DROPDOWN_ITEMS,
  FAQ_ITEMS,
  getTotalProposedRubricWeight,
  HOMEPAGE_NAV_LINKS,
  HOMEPAGE_SECTION_ORDER,
  HOMEPAGE_SIDE_DOT_SECTIONS,
  PLATFORM_DROPDOWN_ITEMS,
  PORTAL_SELECTOR_OPTIONS,
  PROPOSED_RUBRIC_WEIGHTS,
  resolveActiveNavSection,
  RESOURCES_DROPDOWN_ITEMS,
  SIX_AGENT_PROFILES,
  TECH_STACK_ITEMS,
  WORKFLOW_STEPS,
} from './homepageData';

test('homepage structure excludes Problem Statement section and nav anchor', () => {
  assert.equal(HOMEPAGE_SECTION_ORDER.length, 20);
  const hasProblemSection = HOMEPAGE_SECTION_ORDER.some((title) =>
    /problem\s*statement/i.test(title),
  );
  assert.equal(hasProblemSection, false);

  const hasProblemNav = HOMEPAGE_NAV_LINKS.some(
    (link) =>
      /problem/i.test(link.label) || /problem/i.test(link.href),
  );
  assert.equal(hasProblemNav, false);
});

test('desktop navigation follows exact required 8-item order and dropdown definitions', () => {
  assert.deepEqual(
    HOMEPAGE_NAV_LINKS.map((item) => item.label),
    [
      'Home',
      'About',
      'Technology',
      'Resources',
      'Platform',
      'AI Agents',
      'How It Works',
      'Contact',
    ],
  );
  assert.deepEqual(
    RESOURCES_DROPDOWN_ITEMS.map((i) => i.label),
    [
      'Research Overview',
      'Research Methodology',
      'Research Innovations',
      'Assessment Framework',
      'Research Roadmap',
      'Documentation',
      'Frequently Asked Questions',
      'Security & Privacy',
      'Responsible AI',
      'User Guide',
    ],
  );
  assert.deepEqual(
    PLATFORM_DROPDOWN_ITEMS.map((i) => i.label),
    [
      'Platform Overview',
      'Student Assessment',
      'Adaptive AI Viva',
      'Knowledge Intelligence',
      'Evaluation & Reports',
    ],
  );
  assert.deepEqual(
    AGENT_DROPDOWN_ITEMS.map((i) => i.label),
    [
      'Examiner Agent',
      'Reasoning Analysis Agent',
      'Misconception Detection Agent',
      'Adaptive Difficulty Agent',
      'Evaluation Agent',
      'Learning Recommendation Agent',
    ],
  );
  assert.deepEqual(
    PORTAL_SELECTOR_OPTIONS.map((p) => p.href),
    ['/login/student', '/login/faculty', '/login/admin', '/login/researcher'],
  );
});

test('resolveActiveNavSection maps section IDs to top-level navigation keys', () => {
  assert.equal(resolveActiveNavSection('hero'), 'home');
  assert.equal(resolveActiveNavSection('about'), 'about');
  assert.equal(resolveActiveNavSection('technology'), 'technology');
  assert.equal(resolveActiveNavSection('research'), 'resources');
  assert.equal(resolveActiveNavSection('methodology'), 'resources');
  assert.equal(resolveActiveNavSection('security'), 'resources');
  assert.equal(resolveActiveNavSection('responsible-ai'), 'resources');
  assert.equal(resolveActiveNavSection('knowledge-intelligence'), 'platform');
  assert.equal(resolveActiveNavSection('key-features'), 'platform');
  assert.equal(resolveActiveNavSection('why-choose'), 'about');
  assert.equal(resolveActiveNavSection('agents'), 'agents');
  assert.equal(resolveActiveNavSection('how-it-works'), 'how-it-works');
  assert.equal(resolveActiveNavSection('contact'), 'contact');
});

test('proposed rubric weights sum cleanly to 100 percent', () => {
  assert.equal(PROPOSED_RUBRIC_WEIGHTS.length, 5);
  assert.equal(getTotalProposedRubricWeight(), 100);
});

test('six agents, eight workflow steps, eight tech pillars, and eight FAQs are complete', () => {
  assert.equal(SIX_AGENT_PROFILES.length, 6);
  assert.equal(WORKFLOW_STEPS.length, 8);
  assert.equal(TECH_STACK_ITEMS.length, 8);
  assert.equal(FAQ_ITEMS.length, 8);
});

test('side navigation dots list all main homepage sections in scroll order', () => {
  assert.deepEqual(
    HOMEPAGE_SIDE_DOT_SECTIONS.map((s) => s.id),
    [
      'hero',
      'about',
      'technology',
      'how-it-works',
      'key-features',
      'why-choose',
      'final-cta',
      'contact',
    ],
  );
});

test('only Resources, Platform, and AI Agents expose side-menu item lists', () => {
  const withDropdowns = HOMEPAGE_NAV_LINKS.filter(
    (link) => Boolean(link.dropdownItems && link.dropdownItems.length > 0),
  ).map((link) => link.key);
  assert.deepEqual(withDropdowns, ['resources', 'platform', 'agents']);

  const withoutDropdowns = HOMEPAGE_NAV_LINKS.filter(
    (link) => !link.dropdownItems || link.dropdownItems.length === 0,
  ).map((link) => link.key);
  assert.deepEqual(withoutDropdowns, [
    'home',
    'about',
    'technology',
    'how-it-works',
    'contact',
  ]);
});

test('public homepage copy contains zero personal or educational background disclosures', () => {
  const serialized = JSON.stringify({
    RESOURCES_DROPDOWN_ITEMS,
    PLATFORM_DROPDOWN_ITEMS,
    AGENT_DROPDOWN_ITEMS,
    SIX_AGENT_PROFILES,
    WORKFLOW_STEPS,
    TECH_STACK_ITEMS,
    FAQ_ITEMS,
  });
  assert.equal(/\bmca\b|postgraduate|undergraduate|college|university|gmail/i.test(serialized), false);
});
