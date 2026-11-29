import { describe, expect, it } from 'vitest';
import {
  cameraSettingsView,
  classifyCameraSource,
  maskCameraSource,
  type StoredCameraSettings,
} from '../src/modules/camera/settings';
import { isJpeg } from '../src/modules/camera/frame';

describe('classifyCameraSource', () => {
  it('routes rtsp and local files to ffmpeg, http(s) to snapshot fetch', () => {
    expect(classifyCameraSource('rtsp://192.168.0.50:554/stream')).toBe('rtsp');
    expect(classifyCameraSource('RTSP://cam.local/live')).toBe('rtsp');
    expect(classifyCameraSource('file:///tmp/test.mp4')).toBe('rtsp');
    expect(classifyCameraSource('http://192.168.0.50/snapshot.jpg')).toBe('snapshot');
    expect(classifyCameraSource('https://cam.local/img.jpg')).toBe('snapshot');
  });

  it('rejects anything else', () => {
    expect(classifyCameraSource('ftp://cam.local/img.jpg')).toBeNull();
    expect(classifyCameraSource('cam.local/img.jpg')).toBeNull();
    expect(classifyCameraSource('')).toBeNull();
  });
});

describe('maskCameraSource', () => {
  it('keeps scheme, host and port but hides credentials and path', () => {
    const masked = maskCameraSource('rtsp://admin:s3cret@192.168.0.50:554/h264/ch1/main/av_stream');
    expect(masked).toBe('rtsp://192.168.0.50:554/…');
    expect(masked).not.toContain('s3cret');
    expect(masked).not.toContain('admin');
    expect(masked).not.toContain('av_stream');
  });

  it('masks snapshot URLs the same way', () => {
    expect(maskCameraSource('http://user:pass@cam.local/snapshot.jpg?token=abc')).toBe('http://cam.local/…');
  });

  it('never echoes an unparseable value back', () => {
    expect(maskCameraSource('file:///tmp/test.mp4')).toBe('local file');
    expect(maskCameraSource('not a url at all')).toBe('configured source');
  });
});

describe('cameraSettingsView', () => {
  it('reports unconfigured when nothing is stored', () => {
    expect(cameraSettingsView(null)).toEqual({
      configured: false,
      name: '',
      sourceKind: null,
      sourceSummary: null,
      updatedAt: null,
    });
  });

  it('exposes only the masked summary for a stored camera', () => {
    const stored: StoredCameraSettings = {
      name: 'Front door',
      sourceUrl: 'rtsp://admin:s3cret@192.168.0.50:554/stream',
      updatedAt: '2026-11-29T00:00:00.000Z',
    };
    const view = cameraSettingsView(stored);
    expect(view.configured).toBe(true);
    expect(view.name).toBe('Front door');
    expect(view.sourceKind).toBe('rtsp');
    expect(view.sourceSummary).toBe('rtsp://192.168.0.50:554/…');
    expect(JSON.stringify(view)).not.toContain('s3cret');
    expect(JSON.stringify(view)).not.toContain(stored.sourceUrl);
  });
});

describe('isJpeg', () => {
  it('recognises the JPEG magic bytes', () => {
    expect(isJpeg(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00]))).toBe(true);
    expect(isJpeg(Buffer.from([0x89, 0x50, 0x4e, 0x47]))).toBe(false);
    expect(isJpeg(Buffer.alloc(0))).toBe(false);
  });
});
