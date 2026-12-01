import { describe, expect, it } from 'vitest';
import { checkInput, INPUT_LIMITS, sniffType } from '@/lib/photo/input';
import { encodeJpeg } from './helpers/images';

function png(w: number, h: number, animated = false): Uint8Array {
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  const ihdr = new Uint8Array(25);
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, 13);
  ihdr.set([0x49, 0x48, 0x44, 0x52], 4);
  dv.setUint32(8, w);
  dv.setUint32(12, h);
  const actl = new Uint8Array(20);
  new DataView(actl.buffer).setUint32(0, 8);
  actl.set([0x61, 0x63, 0x54, 0x4c], 4);
  const idat = new Uint8Array([0, 0, 0, 0, 0x49, 0x44, 0x41, 0x54, 0, 0, 0, 0]);
  return new Uint8Array([...sig, ...ihdr, ...(animated ? actl : []), ...idat]);
}
const text = (s: string) => new TextEncoder().encode(s);

describe('input validation', () => {
  it('sniffs real types regardless of name', () => {
    expect(sniffType(encodeJpeg(8, 8, 'flat'))).toBe('jpeg');
    expect(sniffType(png(10, 10))).toBe('png');
    expect(sniffType(text('<svg xmlns="http://www.w3.org/2000/svg"></svg>'))).toBe('svg');
    expect(sniffType(text('GIF89a....'))).toBe('gif');
    expect(sniffType(text('RIFF\0\0\0\0WEBPVP8 '))).toBe('webp');
    expect(sniffType(new Uint8Array([0, 0, 0, 24, ...text('ftypheic')]))).toBe('heic');
  });

  it('accepts a normal JPEG and reports size', () => {
    expect(checkInput(encodeJpeg(800, 1000, 'gradient'))).toEqual({
      ok: true,
      type: 'jpeg',
      width: 800,
      height: 1000,
    });
  });

  it('rejects empty, svg, gif, webp, animated png, corrupt and tiny files', () => {
    expect(checkInput(new Uint8Array())).toMatchObject({ code: 'empty' });
    expect(checkInput(text('<svg></svg>'))).toMatchObject({ code: 'unsupported-type' });
    expect(checkInput(text('GIF89a........'))).toMatchObject({ code: 'animated' });
    expect(checkInput(png(500, 500, true))).toMatchObject({ code: 'animated' });
    expect(checkInput(encodeJpeg(800, 800, 'flat').subarray(0, 40))).toMatchObject({ code: 'corrupt' });
    expect(checkInput(encodeJpeg(50, 50, 'flat'))).toMatchObject({ code: 'too-small' });
    expect(checkInput(text('hello world'))).toMatchObject({ code: 'unsupported-type' });
  });

  it('enforces product byte and pixel limits before decoding', () => {
    const big = new Uint8Array(INPUT_LIMITS.maxBytes + 1);
    big.set([0xff, 0xd8, 0xff]);
    expect(checkInput(big)).toMatchObject({ code: 'too-large-bytes' });
    expect(checkInput(png(6000, 5000))).toMatchObject({ code: 'too-large-pixels' });
    expect(checkInput(png(4000, 6000))).toMatchObject({ ok: true });
  });
});
