import punycode from 'punycode/punycode.js';
import { parse } from 'tldts';

export type Rules = {
  tracking: boolean;
  embedded: boolean;
  unicode: boolean;
  formatting: boolean;
  mismatch: boolean;
};

export const defaultRules: Rules = {
  tracking: true,
  embedded: true,
  unicode: true,
  formatting: true,
  mismatch: true,
};

export type Finding = {
  id: string;
  severity: 'warning' | 'notice' | 'info';
  title: string;
  detail: string;
};

export type Inspection = {
  url: string;
  hostname: string;
  unicodeHostname: string;
  domain: string;
  protocol: string;
  labelHost?: string;
  findings: Finding[];
  trackers: string[];
  cleanedUrl: string;
  embedded: string[];
};

const LIMIT = 16_384;
const web = /^https?:\/\//i;
const controls = /[\p{Cc}\p{Cf}\p{Default_Ignorable_Code_Point}\p{Zl}\p{Zp}]/u;
const shorteners = new Set([
  'bit.ly',
  'tinyurl.com',
  't.co',
  'is.gd',
  'ow.ly',
  'buff.ly',
  'rb.gy',
  'shorturl.at',
]);
const options = { allowPrivateDomains: true, extractHostname: false };
const invalid = 'Enter a web address such as https://example.com.';

/** Make invisible and bidirectional controls visible. Render the result as text only. */
export function displayText(input: string): string {
  return input.replace(
    new RegExp(controls.source, 'gu'),
    (char) => '[U+' + char.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0') + ']',
  );
}

function decode(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    // URLSearchParams can tolerate malformed escapes alongside valid ones.
    return (
      new URLSearchParams('v=' + text.replaceAll('&', '%26').replaceAll('+', '%2B')).get('v') ?? text
    );
  }
}

function parseAddress(text: string) {
  const explicit = web.test(text);
  const relative = text.startsWith('//');
  const bare = !explicit && !relative;
  if (
    bare &&
    /^[a-z][a-z0-9+.-]*:/i.test(text) &&
    !/^(?:localhost|[^.\\/:?#]+\.[^\\/:?#]+):\d+(?:[\\/?#]|$)/i.test(text)
  ) {
    throw new Error('Only HTTP and HTTPS web links can be inspected.');
  }
  const source = explicit ? text : (relative ? 'https:' : 'https://') + text;
  const authority = source.slice(source.indexOf('//') + 2).split(/[\\/?#]/, 1)[0]!;
  if (!authority || (bare && authority.includes('@'))) throw new Error(invalid);
  let url: URL;
  try {
    url = new URL(source);
  } catch {
    throw new Error(invalid);
  }
  const hostname = url.hostname.replace(/\.$/, '');
  // Avoid interpreting bare numbers from a QR code (e.g. "2026") as IPv4 hosts.
  const ambiguousNumber =
    /^\d+(?:\.\d+){3}$/.test(hostname) && !/^(?:\d+\.){3}\d+\.?(?::\d+)?$/.test(authority);
  if (
    !hostname ||
    hostname.length > 253 ||
    /[^a-z0-9._:\[\]-]/i.test(hostname) ||
    hostname.split('.').some((part) => !part || part.length > 63) ||
    (bare && (ambiguousNumber || (hostname !== 'localhost' && !/[.:]/.test(hostname))))
  ) {
    throw new Error(invalid);
  }
  const userinfo = authority.includes('@') || Boolean(url.username || url.password);
  url.username = '';
  url.password = '';
  return { url, hostname, userinfo, rawHost: authority.slice(authority.lastIndexOf('@') + 1) };
}

/** A descriptive label such as "Download report.pdf" is not a domain claim. */
function visibleHost(label: string) {
  for (const word of label.slice(0, 2048).split(/\s+/, 32)) {
    const text = word.replace(/^[("'“<]+/u, '').replace(/[)"'”>,.!;]+$/u, '');
    if (!web.test(text) && !/[.。\uFF0E\uFF61]/u.test(text)) continue;
    try {
      const { hostname } = parseAddress(text);
      const info = parse(hostname, options);
      if (
        web.test(text) ||
        info.isIcann ||
        info.isPrivate ||
        info.isIp ||
        /\.(?:example|test|invalid|local)$/.test(hostname)
      ) {
        return { hostname, domain: info.domain || hostname };
      }
    } catch {
      // Other words in the label may still contain a recognizable address.
    }
  }
}

const trackingKey =
  /^(?:utm_[a-z0-9_]+|gclid|gclsrc|dclid|fbclid|msclkid|twclid|ttclid|yclid|igshid|mc_cid|mc_eid|li_fat_id|srsltid|gbraid|wbraid|_ga|_gl)$/i;

// Filtering the raw pairs avoids rewriting unrelated query values, ordering and fragments.
function withoutTrackers(url: URL) {
  const names = new Set<string>();
  let signed = false;
  const keep = url.search
    .slice(1)
    .split('&')
    .filter((pair) => {
      const key = decode(pair.split('=', 1)[0]!);
      if (/^(?:x-amz-signature|x-goog-signature|signature|sig)$/i.test(key)) signed = true;
      if (!trackingKey.test(key)) return true;
      names.add(key);
      return false;
    });
  const start = url.href.indexOf('?');
  const cleanedUrl = !names.size
    ? url.href
    : url.href.slice(0, start) +
      (keep.length ? '?' + keep.join('&') : '') +
      url.href.slice(start + url.search.length);
  return { trackers: [...names], cleanedUrl, signed };
}

function embeddedCandidate(value: string) {
  // Stop as soon as the URL is visible so the nested query retains its own escaping.
  for (let pass = 0; pass <= 3; pass++) {
    value = value.trim();
    if (web.test(value) || value.startsWith('//')) {
      try {
        return parseAddress(value);
      } catch {
        return;
      }
    }
    if (!value.includes('%')) return;
    value = decode(value);
  }
}

function* candidates(url: URL) {
  for (const value of url.searchParams.values()) yield value;
  const fragment = url.hash.slice(1);
  if (fragment) {
    yield fragment;
    if (!web.test(fragment)) yield* new URLSearchParams(fragment).values();
  }
  const path = url.pathname.match(/\/(https?(?::|%3a|%253a).*)/i);
  if (path) yield path[1]!;
}

/** Breadth first, with independent bounds on the number, depth and size of inputs. */
function embeddedLinks(root: URL) {
  const seen = new Set([root.href]);
  const queue = [{ url: root, depth: 0 }];
  const embedded: string[] = [];
  let remaining = 128;
  for (const { url, depth } of queue) {
    for (const value of candidates(url)) {
      if (--remaining < 0) return { embedded, limited: true };
      const match = embeddedCandidate(value);
      if (!match) continue;
      if (match.userinfo) {
        // Otherwise even a scrubbed nested URL would remain exposed in the outer query.
        throw new Error('An embedded link includes sign-in details. Remove them and try again.');
      }
      if (seen.has(match.url.href)) continue;
      if (embedded.length >= 6 || depth >= 3) return { embedded, limited: true };
      seen.add(match.url.href);
      queue.push({ url: match.url, depth: depth + 1 });
      embedded.push(match.url.href);
    }
  }
  return { embedded, limited: false };
}

export function inspectLink(input: string, label = '', rules: Partial<Rules> = {}): Inspection {
  if (typeof input !== 'string') throw new Error(invalid);
  if (input.length > LIMIT) throw new Error('This link exceeds the 16,384 character limit.');
  if (!input.trim()) throw new Error('Paste a web link to inspect.');
  const enabled = { ...defaultRules, ...rules };
  const { url, hostname, rawHost, userinfo } = parseAddress(input.trim());
  const { domain: registered, isIp, subdomain } = parse(hostname, options);
  const domain = registered || hostname;
  const unicodeHostname = punycode.toUnicode(hostname);
  const visible = enabled.mismatch ? visibleHost(label) : undefined;
  const findings: Finding[] = [];
  const add = (id: string, severity: Finding['severity'], title: string, detail: string) =>
    findings.push({ id, severity, title, detail });

  if (visible && visible.domain !== domain) {
    add(
      'mismatch',
      'warning',
      'Domain mismatch',
      'The label shows ' + visible.hostname + ', but the destination domain is ' + domain + '.',
    );
  } else if (visible && visible.hostname.replace(/^www\./, '') !== hostname.replace(/^www\./, '')) {
    add(
      'subdomain',
      'notice',
      'Different hostname',
      'The label shows ' + visible.hostname + '. The link uses a different host on the same domain.',
    );
  }
  // Disclose this change even if formatting checks are switched off.
  if (userinfo) {
    add(
      'userinfo',
      'warning',
      'Sign-in details removed',
      'Text before @ can obscure the host. Displayed and copied URLs omit that text.',
    );
  }
  if (enabled.unicode) {
    // Whitespace between rows and emoji presentation selectors are ordinary label text.
    const labelText = label.slice(0, 2048).replace(/[\n\r\t\uFE0E\uFE0F]/gu, '');
    if (controls.test(input) || controls.test(decode(input)) || controls.test(labelText)) {
      add(
        'invisible',
        'warning',
        'Hidden characters',
        'The address or label contains invisible characters that can change how text appears.',
      );
    }
    const mixed = unicodeHostname
      .split('.')
      .some(
        (part) =>
          [/\p{Script=Latin}/u, /\p{Script=Greek}/u, /\p{Script=Cyrillic}/u].filter((re) =>
            re.test(part),
          ).length > 1,
      );
    if (mixed) {
      add(
        'mixed-script',
        'warning',
        'Mixed writing systems',
        'One part of the hostname combines scripts with lookalike letters. Compare its ASCII spelling.',
      );
    } else if (unicodeHostname !== hostname || /[^\x00-\x7F]/.test(rawHost)) {
      add(
        'unicode',
        'notice',
        'Internationalized hostname',
        'The displayed spelling can differ from the encoded hostname. Compare both forms.',
      );
    }
  }
  if (enabled.formatting) {
    if (subdomain && /(?:^|\.)[^.]+\.(?:com|org|net|gov|edu|io|co\.uk)(?:\.|$)/.test(subdomain)) {
      add(
        'decoy-domain',
        'warning',
        'Domain in a subdomain',
        'A domain-like name appears before the actual domain, ' + domain + '.',
      );
    } else if (subdomain && subdomain.split('.').length >= 4) {
      add(
        'deep',
        'notice',
        'Long subdomain',
        'Several names appear before the destination domain, ' + domain + '.',
      );
    }
    if (rawHost.includes('%') || input.includes('\\')) {
      add(
        'normalized',
        'notice',
        'Unusual address formatting',
        'The address contains an encoded host or a backslash. Check the parsed hostname.',
      );
    }
    if (isIp)
      add('ip', 'notice', 'IP address', 'The link uses a numeric address instead of a domain name.');
    if (url.protocol === 'http:') {
      add(
        'http',
        'notice',
        'Plain HTTP',
        'This address uses HTTP. Check whether the site offers HTTPS.',
      );
    }
    if (url.port) add('port', 'notice', 'Nonstandard port', 'The link specifies port ' + url.port + '.');
    if (shorteners.has(hostname.replace(/^www\./, ''))) {
      add(
        'shortener',
        'notice',
        'Short link',
        'This service may redirect you. The final destination is unknown.',
      );
    }
  }
  const { embedded, limited } = enabled.embedded ? embeddedLinks(url) : { embedded: [], limited: false };
  if (embedded.length) {
    add(
      'embedded',
      'notice',
      embedded.length === 1 ? 'Embedded link' : 'Embedded links',
      'This address contains another URL. It may be used for a redirect. No links were followed.',
    );
  }
  if (limited)
    add('limit', 'notice', 'Partial inspection', 'The link exceeded the nested URL scan limit.');
  const { trackers, cleanedUrl, signed } = enabled.tracking
    ? withoutTrackers(url)
    : { trackers: [], cleanedUrl: url.href, signed: false };
  if (trackers.length) {
    add(
      'tracking',
      signed ? 'notice' : 'info',
      'Tracking parameters',
      signed
        ? 'This link appears signed. Removing parameters may invalidate it.'
        : 'Recognized tracking fields can be removed from a copy of this link.',
    );
  }
  const priority = { warning: 0, notice: 1, info: 2 };
  findings.sort((a, b) => priority[a.severity] - priority[b.severity]);
  return {
    url: url.href,
    hostname,
    unicodeHostname: displayText(unicodeHostname),
    domain,
    protocol: url.protocol.slice(0, -1),
    labelHost: visible?.hostname,
    findings,
    trackers,
    cleanedUrl,
    embedded,
  };
}
