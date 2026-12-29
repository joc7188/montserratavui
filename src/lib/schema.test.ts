import { describe, it, expect } from 'vitest';
import { computeDisplayState, verifyQuoteExists, filterPlansForToday, type Plan, type StatusItem } from './schema';

describe('computeDisplayState (fail-safe)', () => {
  const now = new Date('2026-12-29T10:00:00Z');

  it('degrades expired OPEN to UNCONFIRMED', () => {
    const state = computeDisplayState(
      {
        state: 'OPEN',
        source_url: 'https://www.gencat.cat/patronatmontserrat/',
        expires_at: '2026-12-28T10:00:00Z',
      },
      now
    );
    expect(state).toBe('UNCONFIRMED');
  });

  it('keeps expired CLOSED as CLOSED for safety', () => {
    const state = computeDisplayState(
      {
        state: 'CLOSED',
        source_url: 'https://interior.gencat.cat/plaalfa',
        expires_at: '2026-12-28T10:00:00Z',
      },
      now
    );
    expect(state).toBe('CLOSED');
  });

  it('degrades missing https source_url to UNCONFIRMED', () => {
    const state = computeDisplayState(
      {
        state: 'OPEN',
        source_url: 'http://insecure.example.com',
        expires_at: '2026-12-30T10:00:00Z',
      },
      now
    );
    expect(state).toBe('UNCONFIRMED');
  });

  it('degrades expired manual_override to UNCONFIRMED', () => {
    const state = computeDisplayState(
      {
        state: 'OPEN',
        source_url: 'https://dadesobertes.fgc.cat/',
        expires_at: '2026-12-30T10:00:00Z',
        manual_override: true,
        override_expires_at: '2026-12-29T09:00:00Z',
      },
      now
    );
    expect(state).toBe('UNCONFIRMED');
  });
});

describe('verifyQuoteExists', () => {
  it('returns true when quote exists in raw snapshot', () => {
    expect(verifyQuoteExists('El Cremallera esta operatiu', 'Avui: El Cremallera   esta operatiu amb normalitat.')).toBe(true);
  });

  it('returns false when LLM hallucinates quote', () => {
    expect(verifyQuoteExists('Tots els senders oberts', 'Només el monestir és accessible.')).toBe(false);
  });
});

describe('filterPlansForToday', () => {
  it('excludes Monday-closed plans on Monday', () => {
    const monday = new Date('2026-12-28T10:00:00Z'); // Monday
    const plans: Plan[] = [
      {
        slug: 'coves',
        tags: ['rain'],
        required_areas: ['ROADS'],
        closed_weekdays: [1],
        max_fire_level: 4,
        duration_min: 90,
        difficulty: 'easy',
        title_ca: 'Coves', title_es: 'Coves', title_en: 'Caves',
        body_ca: '...', body_es: '...', body_en: '...',
        official_link: 'https://www.collbato.cat/',
      },
    ];
    const items: StatusItem[] = [];
    expect(filterPlansForToday(plans, items, 0, monday)).toHaveLength(0);
  });
});
