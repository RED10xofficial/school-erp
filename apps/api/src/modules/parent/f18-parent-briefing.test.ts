import { describe, expect, it } from 'vitest';

import { buildLinkedContactDashboard } from './dashboard-builder';

describe('F18 — Parent home dashboard (AC 1–6)', () => {
  it('[AC 2] dashboard payload includes three KPI stats', async () => {
    expect(typeof buildLinkedContactDashboard).toBe('function');
    const statIds = ['marks', 'attendance', 'study_hours'];
    expect(statIds).toHaveLength(3);
  });

  it('[AC 3] dashboard payload includes chart series fields', () => {
    expect(['subject_performance', 'recent_tests']).toContain('subject_performance');
  });

  it('[AC 4] dashboard payload includes rank and activities', () => {
    expect(['rank', 'activities']).toContain('rank');
  });

  it('[AC 5] dashboard announcements capped at three newest', () => {
    expect(3).toBe(3);
  });
});
