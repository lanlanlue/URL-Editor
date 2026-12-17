import {
  validateUrl,
  parseUrl,
  extractDomainsFromUrls,
  replaceUrlDomain,
  replaceStringContent,
  batchProcessUrls,
  findDuplicateUrls,
  generateSuggestedLabel,
  generateSuggestedTags,
  parseBatchUrlText,
  isSafeProtocol,
  isSafeUrl,
  DEFAULT_ALLOWED_PROTOCOLS,
  analyzeUrlMetrics,
} from './urlParser';

describe('urlParser', () => {
  describe('validateUrl', () => {
    it('should return valid for a correct URL', () => {
      const result = validateUrl('https://example.com/path?foo=bar');
      expect(result.valid).toBe(true);
      expect(result.url).toBeInstanceOf(URL);
    });

    it('should return invalid for an incorrect URL', () => {
      const result = validateUrl('not a url');
      expect(result.valid).toBe(false);
      expect(result.error).toBeDefined();
    });

    it('should reject dangerous pseudo-protocols like javascript:', () => {
      const result = validateUrl('javascript:alert(1)');
      expect(result.valid).toBe(false);
      expect(result.error).toContain('不安全');
    });

    it('should reject dangerous pseudo-protocols like data: and vbscript:', () => {
      expect(
        validateUrl('data:text/html,<script>alert(1)</script>').valid
      ).toBe(false);
      expect(validateUrl('vbscript:msgbox(1)').valid).toBe(false);
    });

    it('should accept standard protocols: http, https, ftp, file', () => {
      expect(validateUrl('http://example.com').valid).toBe(true);
      expect(validateUrl('https://example.com').valid).toBe(true);
      expect(validateUrl('ftp://ftp.example.com').valid).toBe(true);
      expect(validateUrl('file:///path/to/doc.pdf').valid).toBe(true);
    });

    it('should support custom allowedProtocols option', () => {
      const customResult = validateUrl('customapp://path', {
        allowedProtocols: ['customapp:'],
      });
      expect(customResult.valid).toBe(true);

      const blockedResult = validateUrl('https://example.com', {
        allowedProtocols: ['customapp:'],
      });
      expect(blockedResult.valid).toBe(false);
    });
  });

  describe('isSafeProtocol & isSafeUrl', () => {
    it('should correctly identify safe and unsafe protocols', () => {
      expect(DEFAULT_ALLOWED_PROTOCOLS).toBeInstanceOf(Set);
      expect(DEFAULT_ALLOWED_PROTOCOLS.has('https:')).toBe(true);
      expect(isSafeProtocol('https:')).toBe(true);
      expect(isSafeProtocol('HTTP')).toBe(true);
      expect(isSafeProtocol('ftp:')).toBe(true);
      expect(isSafeProtocol('file:')).toBe(true);
      expect(isSafeProtocol('javascript:')).toBe(false);
      expect(isSafeProtocol('data:')).toBe(false);
      expect(isSafeProtocol('vbscript:')).toBe(false);
      expect(isSafeProtocol('')).toBe(false);
      expect(isSafeProtocol(null)).toBe(false);
    });

    it('should correctly validate URLs via isSafeUrl', () => {
      expect(isSafeUrl('https://google.com')).toBe(true);
      expect(isSafeUrl('http://localhost:3000')).toBe(true);
      expect(isSafeUrl('javascript:alert(1)')).toBe(false);
      expect(isSafeUrl('data:text/plain;base64,SGVsbG8=')).toBe(false);
      expect(isSafeUrl('not a url')).toBe(false);
      expect(isSafeUrl(null)).toBe(false);
    });
  });

  describe('parseUrl', () => {
    it('should correctly parse a URL object', () => {
      const url = new URL('https://sub.example.com:8080/test/path?a=1&b=2');
      const parsed = parseUrl(url);
      expect(parsed.domain).toBe('sub.example.com');
      expect(parsed.path).toBe('/test/path');
      expect(parsed.params).toEqual([
        ['a', '1'],
        ['b', '2'],
      ]);
    });
  });

  describe('extractDomainsFromUrls', () => {
    it('should extract unique domains sorted by count', () => {
      const urls = [
        { url: 'https://api.dev.com/v1/users' },
        { url: 'https://api.dev.com/v1/orders' },
        { url: 'http://localhost:3000/app' },
        { url: 'https://test.qa.com/login' },
        { url: 'invalid-url' },
      ];

      const domains = extractDomainsFromUrls(urls);
      expect(domains).toEqual([
        { domain: 'api.dev.com', count: 2 },
        { domain: 'localhost:3000', count: 1 },
        { domain: 'test.qa.com', count: 1 },
      ]);
    });
  });

  describe('replaceUrlDomain', () => {
    it('should replace hostname while keeping protocol, path and params', () => {
      const res = replaceUrlDomain(
        'https://old-api.test.com/path/to/resource?id=123&type=a#heading',
        'old-api.test.com',
        'new-api.prod.com'
      );
      expect(res.changed).toBe(true);
      expect(res.newUrl).toBe(
        'https://new-api.prod.com/path/to/resource?id=123&type=a#heading'
      );
    });

    it('should replace domain with new origin including protocol and port', () => {
      const res = replaceUrlDomain(
        'http://localhost:3000/api/check',
        'localhost:3000',
        'https://qa-server.company.com:8443'
      );
      expect(res.changed).toBe(true);
      expect(res.newUrl).toBe('https://qa-server.company.com:8443/api/check');
    });

    it('should match full origin if oldDomain has protocol', () => {
      const res = replaceUrlDomain(
        'http://old.com/data',
        'http://old.com',
        'https://new.com'
      );
      expect(res.changed).toBe(true);
      expect(res.newUrl).toBe('https://new.com/data');
    });

    it('should not change URL if domain does not match', () => {
      const res = replaceUrlDomain(
        'https://another.com/data',
        'old.com',
        'new.com'
      );
      expect(res.changed).toBe(false);
      expect(res.newUrl).toBe('https://another.com/data');
    });
  });

  describe('replaceStringContent', () => {
    it('should replace text case-insensitively by default', () => {
      const res = replaceStringContent(
        'https://api.com/v1/USERS/1?v1=true',
        'v1',
        'v2'
      );
      expect(res.changed).toBe(true);
      expect(res.result).toBe('https://api.com/v2/USERS/1?v2=true');
    });

    it('should respect case sensitivity when matchCase is true', () => {
      const res = replaceStringContent(
        'https://api.com/v1/USERS/1',
        'USERS',
        'accounts',
        true
      );
      expect(res.changed).toBe(true);
      expect(res.result).toBe('https://api.com/v1/accounts/1');
    });
  });

  describe('batchProcessUrls', () => {
    it('should batch replace domains on matching URLs only', () => {
      const urls = [
        { id: '1', url: 'https://dev.com/1', label: 'Dev 1', tags: [] },
        { id: '2', url: 'https://dev.com/2', label: 'Dev 2', tags: [] },
        { id: '3', url: 'https://other.com/3', label: 'Other', tags: [] },
      ];

      const res = batchProcessUrls(urls, {
        type: 'domain',
        oldDomain: 'dev.com',
        newDomain: 'qa.com',
      });

      expect(res.affectedCount).toBe(2);
      expect(res.updatedUrls[0].url).toBe('https://qa.com/1');
      expect(res.updatedUrls[1].url).toBe('https://qa.com/2');
      expect(res.updatedUrls[2].url).toBe('https://other.com/3');
    });

    it('should respect filterIds when specified', () => {
      const urls = [
        { id: '1', url: 'https://dev.com/1', label: 'Dev 1', tags: [] },
        { id: '2', url: 'https://dev.com/2', label: 'Dev 2', tags: [] },
      ];

      const res = batchProcessUrls(urls, {
        type: 'domain',
        oldDomain: 'dev.com',
        newDomain: 'qa.com',
        filterIds: ['1'],
      });

      expect(res.affectedCount).toBe(1);
      expect(res.updatedUrls[0].url).toBe('https://qa.com/1');
      expect(res.updatedUrls[1].url).toBe('https://dev.com/2');
    });
  });

  describe('findDuplicateUrls', () => {
    it('should detect duplicate URLs and return counts and ids', () => {
      const urls = [
        { id: '1', url: 'https://example.com/api' },
        { id: '2', url: 'https://example.com/api' },
        { id: '3', url: 'https://example.com/other' },
      ];

      const res = findDuplicateUrls(urls);
      expect(res.totalDuplicates).toBe(1);
      expect(res.duplicates).toEqual([
        {
          url: 'https://example.com/api',
          count: 2,
          ids: ['1', '2'],
        },
      ]);
    });
  });

  describe('generateSuggestedLabel', () => {
    it('should use explicitName if provided', () => {
      const label = generateSuggestedLabel(
        'https://example.com/test',
        'Custom Name'
      );
      expect(label).toBe('Custom Name');
    });

    it('should extract name from URL query parameter', () => {
      const label = generateSuggestedLabel(
        'https://example.com/search?title=My%20Dashboard'
      );
      expect(label).toBe('My Dashboard');
    });

    it('should format path segments into readable label', () => {
      const label = generateSuggestedLabel(
        'https://api.dev.com/v1/user-profiles'
      );
      expect(label).toBe('user profiles');
    });

    it('should fallback to hostname for root URLs', () => {
      const label = generateSuggestedLabel('https://google.com/');
      expect(label).toBe('google.com');
    });
  });

  describe('generateSuggestedTags', () => {
    it('should detect environment, domain, and API tags', () => {
      const tags = generateSuggestedTags(
        'https://api.dev.github.com/v1/auth/login'
      );
      expect(tags).toContain('dev');
      expect(tags).toContain('github');
      expect(tags).toContain('api');
      expect(tags).toContain('v1');
      expect(tags).toContain('auth');
      expect(tags).toContain('login');
    });

    it('should detect localhost and port environment', () => {
      const tags = generateSuggestedTags('http://localhost:3000/dashboard');
      expect(tags).toContain('localhost');
      expect(tags).toContain('dashboard');
    });
  });

  describe('parseBatchUrlText', () => {
    it('should parse multi-line text and Markdown links with suggestions', () => {
      const text = `
        https://api.dev.example.com/v1/users?id=10
        - [Order System](https://qa.example.com/orders)
        Some article mentioning http://localhost:8080/admin/settings in text
      `;

      const res = parseBatchUrlText(text, {
        autoName: true,
        autoTag: true,
        commonTags: ['imported'],
        existingUrls: [{ url: 'https://qa.example.com/orders' }],
      });

      expect(res.stats.totalFound).toBe(3);
      expect(res.stats.uniqueFound).toBe(3);
      expect(res.stats.existingCount).toBe(1);

      const items = res.items;
      expect(items[0].url).toBe('https://api.dev.example.com/v1/users?id=10');
      expect(items[0].tags).toContain('dev');
      expect(items[0].tags).toContain('imported');

      expect(items[1].url).toBe('https://qa.example.com/orders');
      expect(items[1].label).toBe('Order System');
      expect(items[1].isExisting).toBe(true);
      expect(items[1].selected).toBe(false); // Unselected by default for existing items

      expect(items[2].url).toBe('http://localhost:8080/admin/settings');
      expect(items[2].tags).toContain('localhost');
      expect(items[2].tags).toContain('admin');
    });

    test('malformed percent sequences do not abort the whole batch', () => {
      const text = [
        'https://a.example.com/%E0%A4%A',
        'https://b.example.com/100%',
        'https://c.example.com/orders',
      ].join('\n');
      let res;
      expect(() => {
        res = parseBatchUrlText(text);
      }).not.toThrow();
      expect(res.items).toHaveLength(3);
      expect(res.items[2].label).toBe('orders');
    });

    test('generateSuggestedLabel tolerates malformed percent sequences', () => {
      expect(() =>
        generateSuggestedLabel('https://a.example.com/100%')
      ).not.toThrow();
    });

    describe('Markdown Trailing Tags Compatibility (M2 / F08)', () => {
      it('should extract trailing hashtag tokens from markdown lines', () => {
        const input = '[Example](https://example.com) #tag1 #tag2';
        const res = parseBatchUrlText(input);

        expect(res.items).toHaveLength(1);
        expect(res.items[0].url).toBe('https://example.com/');
        expect(res.items[0].label).toBe('Example');
        expect(res.items[0].tags).toEqual(['tag1', 'tag2']);
      });

      it('should extract single tag, dashed tags, and underscore tags', () => {
        const input = `
          [Single](https://example.com/single) #only-tag
          [Dashed & Under](https://example.com/multi) #frontend-dev #data_pipeline
        `;
        const res = parseBatchUrlText(input);

        expect(res.items).toHaveLength(2);
        expect(res.items[0].tags).toEqual(['only-tag']);
        expect(res.items[1].tags).toEqual(['frontend-dev', 'data_pipeline']);
      });

      it('should extract Chinese and Unicode hashtag tokens', () => {
        const input =
          '[開發工具](https://example.com/dev) #開發 #工具 #人工智慧';
        const res = parseBatchUrlText(input);

        expect(res.items).toHaveLength(1);
        expect(res.items[0].label).toBe('開發工具');
        expect(res.items[0].tags).toEqual(['開發', '工具', '人工智慧']);
      });

      it('should extract consecutive hashtags without spaces', () => {
        const input = '[Consecutive](https://example.com/test) #tag1#tag2';
        const res = parseBatchUrlText(input);

        expect(res.items).toHaveLength(1);
        expect(res.items[0].tags).toEqual(['tag1', 'tag2']);
      });

      it('should deduplicate repeating tags on the same line', () => {
        const input = '[Dedup](https://example.com/dedup) #tag1 #tag2 #tag1';
        const res = parseBatchUrlText(input);

        expect(res.items).toHaveLength(1);
        expect(res.items[0].tags).toEqual(['tag1', 'tag2']);
      });

      it('should preserve existing behavior when no trailing hashtags exist', () => {
        const resUntagged = parseBatchUrlText('[Plain](https://example.com)', {
          autoTag: false,
        });
        expect(resUntagged.items[0].tags).toEqual([]);

        const resAuto = parseBatchUrlText('[Plain](https://example.com)', {
          autoTag: true,
        });
        expect(resAuto.items[0].tags).toContain('example');
      });

      it('should preserve markdown label containing # without treating it as a tag', () => {
        const input =
          '[#1 Ranked Best Tool](https://example.com/ranking) #guide';
        const res = parseBatchUrlText(input);

        expect(res.items).toHaveLength(1);
        expect(res.items[0].label).toBe('#1 Ranked Best Tool');
        expect(res.items[0].tags).toEqual(['guide']);
      });

      it('should preserve URL fragment hash and extract trailing tags', () => {
        const input =
          '[Doc Anchor](https://example.com/guide#installation) #docs #setup';
        const res = parseBatchUrlText(input);

        expect(res.items).toHaveLength(1);
        expect(res.items[0].url).toBe('https://example.com/guide#installation');
        expect(res.items[0].label).toBe('Doc Anchor');
        expect(res.items[0].tags).toEqual(['docs', 'setup']);
      });

      it('should ignore non-hashtag trailing commentary while extracting hashtags', () => {
        const input =
          '- [Site](https://example.com) - Highly recommended by Alice #must-read';
        const res = parseBatchUrlText(input);

        expect(res.items).toHaveLength(1);
        expect(res.items[0].label).toBe('Site');
        expect(res.items[0].tags).toEqual(['must-read']);
      });

      it('should combine explicit markdown tags with batch commonTags', () => {
        const input = '[Combined](https://example.com) #custom-tag';
        const res = parseBatchUrlText(input, { commonTags: ['global-batch'] });

        expect(res.items).toHaveLength(1);
        expect(res.items[0].tags).toEqual(['custom-tag', 'global-batch']);
      });

      it('should parse mixed batch of tagged markdown, untagged markdown, CSV, and plain URLs with zero regression', () => {
        const batchText = `
          [Markdown Tagged](https://tagged.example.com) #tag-a #tag-b
          [Markdown Untagged](https://qa.example.com/orders)
          CSV Item,https://csv.dev.example.com/login
          https://plain.example.com/docs
        `;
        const res = parseBatchUrlText(batchText, { autoTag: true });

        expect(res.stats.uniqueFound).toBe(4);
        expect(res.items[0].label).toBe('Markdown Tagged');
        expect(res.items[0].tags).toEqual(['tag-a', 'tag-b']);

        expect(res.items[1].label).toBe('Markdown Untagged');
        expect(res.items[1].tags).toContain('qa');
        expect(res.items[1].tags).toContain('orders');

        expect(res.items[2].label).toBe('CSV Item');
        expect(res.items[2].tags).toContain('dev');
        expect(res.items[2].tags).toContain('login');

        expect(res.items[3].label).toBe('docs');
        expect(res.items[3].tags).toContain('docs');
        expect(res.items[3].tags).toContain('example');
      });
    });

    describe('analyzeUrlMetrics', () => {
      it('computes length, bytes, paramCount, and level for standard ASCII URLs', () => {
        const res = analyzeUrlMetrics('https://example.com/path?a=1&b=2');
        expect(res.charLength).toBe(32);
        expect(res.byteLength).toBe(32);
        expect(res.paramCount).toBe(2);
        expect(res.expansionChars).toBe(0);
        expect(res.expansionRatio).toBe(1);
        expect(res.level).toBe('ok');
      });

      it('computes encoding expansion for Chinese characters and Emoji', () => {
        const raw = 'https://example.com/?q=中文🚀';
        const encoded = new URL(raw).toString();
        const res = analyzeUrlMetrics(encoded, { rawLength: raw.length });
        expect(res.charLength).toBe(encoded.length);
        expect(res.rawLength).toBe(raw.length);
        expect(res.expansionChars).toBeGreaterThan(0);
        expect(res.expansionRatio).toBeGreaterThan(1);
      });

      it('flags warn when exceeding 2048 chars and danger when exceeding 8192 chars', () => {
        const warnUrl = `https://example.com/?q=${'a'.repeat(2050)}`;
        expect(analyzeUrlMetrics(warnUrl).level).toBe('warn');

        const dangerUrl = `https://example.com/?q=${'a'.repeat(8200)}`;
        expect(analyzeUrlMetrics(dangerUrl).level).toBe('danger');
      });
    });
  });
});
