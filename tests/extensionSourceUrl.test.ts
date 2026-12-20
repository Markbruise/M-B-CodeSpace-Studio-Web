import { describe, expect, it } from 'vitest';
import { validateExtensionSourceUrl } from '../src/core/extensionSystem';

describe('validateExtensionSourceUrl', () => {
  it('accepts a public HTTPS hostname', () => {
    expect(() =>
      validateExtensionSourceUrl('https://extensions.example.org/catalog.json', 'marketplace'),
    ).not.toThrow();
  });

  it.each([
    'http://extensions.example.org/catalog.json',
    'https://localhost/catalog.json',
    'https://127.0.0.1/catalog.json',
    'https://192.168.1.20/package.zip',
    'https://service.local/catalog.json',
    'https://service.internal/catalog.json',
    'https://user:password@extensions.example.org/catalog.json',
    'https://single-label/catalog.json',
  ])('rejects unsafe or unsupported URL %s', (url) => {
    expect(() => validateExtensionSourceUrl(url, 'marketplace')).toThrow();
  });

  it('rejects malformed URLs', () => {
    expect(() => validateExtensionSourceUrl('not a URL', 'marketplace')).toThrow();
  });
});
