import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  PHOTOS_PROCESSED_BASE,
  PHOTOS_PROCESSED_PATH,
  fetchPhotosProcessed,
  formatCount,
  photosProcessedTotal,
  recordPhotoProcessed,
} from '@/lib/photoCounter';

afterEach(() => vi.unstubAllGlobals());

describe('photos processed counter', () => {
  it('starts at the owner figure and adds the server count', () => {
    expect(PHOTOS_PROCESSED_BASE).toBe(4397);
    expect(photosProcessedTotal(0)).toBe(4397);
    expect(photosProcessedTotal(3)).toBe(4400);
  });

  it('ignores invalid server values', () => {
    for (const v of [-1, 1.5, NaN, Infinity, '12', null, undefined, 2 ** 60]) {
      expect(photosProcessedTotal(v)).toBe(4397);
    }
  });

  it('formats with thousands separators', () => {
    expect(formatCount(4397)).toBe('4,397');
    expect(formatCount(1234567)).toBe('1,234,567');
  });

  it('reads the count, and returns null when unavailable', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('{"count": 10}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    expect(await fetchPhotosProcessed()).toBe(4407);
    fetchMock.mockResolvedValue(new Response('down', { status: 503 }));
    expect(await fetchPhotosProcessed()).toBeNull();
    fetchMock.mockRejectedValue(new TypeError('offline'));
    expect(await fetchPhotosProcessed()).toBeNull();
  });

  it('records with an empty same-origin POST that carries nothing about the photo', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('{"count": 1}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    recordPhotoProcessed();
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(PHOTOS_PROCESSED_PATH);
    expect(init.method).toBe('POST');
    expect(init.body).toBeUndefined();
    expect(init.credentials).toBe('omit');
    expect(init.headers).toEqual({ 'X-PortPose-Event': 'download' });
  });
});
