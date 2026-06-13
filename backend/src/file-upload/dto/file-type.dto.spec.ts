import { getPreviewCategory, isVideo, isPdf, isImage, isOffice } from './file-type.dto';

describe('file-type preview classification', () => {
  it('classifies images', () => {
    expect(getPreviewCategory('png')).toBe('image');
    expect(getPreviewCategory('JPG')).toBe('image'); // 大小写不敏感
    expect(isImage('jpeg')).toBe(true);
  });

  it('classifies pdf as its own category, taking precedence over office', () => {
    // pdf 同时存在于 office 的 word 列表中，但应优先归为 pdf 走浏览器内联
    expect(getPreviewCategory('pdf')).toBe('pdf');
    expect(isPdf('pdf')).toBe(true);
  });

  it('classifies videos', () => {
    expect(getPreviewCategory('mp4')).toBe('video');
    expect(getPreviewCategory('MKV')).toBe('video');
    expect(isVideo('webm')).toBe(true);
  });

  it('classifies office documents', () => {
    expect(getPreviewCategory('docx')).toBe('office');
    expect(getPreviewCategory('xlsx')).toBe('office');
    expect(getPreviewCategory('pptx')).toBe('office');
    expect(isOffice('docx')).toBe(true);
  });

  it('falls back to download for unknown or empty types', () => {
    expect(getPreviewCategory('zip')).toBe('download');
    expect(getPreviewCategory('exe')).toBe('download');
    expect(getPreviewCategory('')).toBe('download');
    expect(getPreviewCategory(undefined)).toBe('download');
  });
});
