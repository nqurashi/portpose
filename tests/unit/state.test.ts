import { describe, expect, it } from 'vitest';
import { initialState, outputSize, reducer, type ToolState } from '@/components/tool/state';
import { isCovered } from '@/lib/photo/geometry';

const withPhoto = (s: ToolState) => reducer(s, { type: 'photoLoaded', size: { w: 3000, h: 4000 } });

describe('tool state', () => {
  it('starts at format, or at photo when a format is preselected', () => {
    expect(initialState(null).step).toBe('format');
    expect(initialState('us-visa').step).toBe('photo');
  });

  it('loading a photo creates a covering transform and moves to adjust', () => {
    const s = withPhoto(initialState('us-visa'));
    expect(s.step).toBe('adjust');
    expect(s.transform && isCovered(s.transform, s.photoSize!, outputSize(s))).toBe(true);
  });

  it('cannot enable background replacement on U.S. profiles', () => {
    for (const id of ['us-visa', 'us-passport-2in'] as const) {
      const s = reducer(withPhoto(initialState(id)), { type: 'setBackgroundReplaced', on: true });
      expect(s.backgroundReplaced).toBe(false);
    }
  });

  it('custom copy keeps the pixel size; returning to a U.S. profile restores the original background', () => {
    let s = withPhoto(initialState('us-passport-2in'));
    s = reducer(s, { type: 'makeCustomCopy' });
    expect(s.profileId).toBe('custom');
    expect(outputSize(s)).toEqual({ w: 600, h: 600 });
    s = reducer(s, { type: 'setBackgroundReplaced', on: true });
    expect(s.backgroundReplaced).toBe(true);
    s = reducer(s, { type: 'goto', step: 'review' });
    s = reducer(s, { type: 'selectProfile', id: 'us-visa' });
    expect(s.backgroundReplaced).toBe(false);
    expect(s.step).toBe('adjust'); // fresh review required
  });

  it('cannot reach adjust or review without a photo', () => {
    expect(reducer(initialState('us-visa'), { type: 'goto', step: 'review' }).step).toBe('photo');
  });

  it('user edits mark the state as edited; reset clears it', () => {
    let s = withPhoto(initialState('us-visa'));
    s = reducer(s, { type: 'setTransform', transform: { ...s.transform!, tx: 50 }, byUser: true });
    expect(s.edited).toBe(true);
    s = reducer(s, { type: 'resetFraming' });
    expect(s.edited).toBe(false);
  });

  it('clearing the photo discards derived state', () => {
    let s = withPhoto(initialState('custom'));
    s = reducer(s, { type: 'setBackgroundReplaced', on: true });
    s = reducer(s, { type: 'clearPhoto' });
    expect(s).toMatchObject({ photoSize: null, transform: null, backgroundReplaced: false, step: 'photo' });
  });
});
