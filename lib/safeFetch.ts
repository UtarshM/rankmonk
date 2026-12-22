import { lookup } from 'dns/promises';
import { isIP } from 'net';

/**
 * Server-side fetch for URLs that come from users or from scraped pages.
 * Only http/https on ports 80/443, and every hop (redirects included) must resolve to a
 * public address, so the server cannot be pointed at localhost, private networks or the
 * cloud metadata service.
 */

export class UnsafeUrlError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UnsafeUrlError';
  }
}

function ipv4ToInt(ip: string) {
  return ip.split('.').reduce((acc, part) => (acc << 8) + Number(part), 0) >>> 0;
}

const V4_BLOCKS: Array<[string, number]> = [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4]
];

function isPrivateV4(ip: string) {
  const n = ipv4ToInt(ip);
  return V4_BLOCKS.some(([base, bits]) => {
    const mask = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0;
    return (n & mask) === (ipv4ToInt(base) & mask);
  });
}

function isPrivateV6(ip: string) {
  const lower = ip.toLowerCase();
  if (lower === '::' || lower === '::1') return true;
  const mapped = lower.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return isPrivateV4(mapped[1]);
  if (/^::ffff:[0-9a-f]{1,4}:[0-9a-f]{1,4}$/.test(lower)) return true; // mapped v4 in hex form
  const first = parseInt(lower.split(':')[0] || '0', 16);
  if ((first & 0xfe00) === 0xfc00) return true; // fc00::/7 unique local
  if ((first & 0xffc0) === 0xfe80) return true; // fe80::/10 link local
  if ((first & 0xff00) === 0xff00) return true; // multicast
  if (lower.startsWith('64:ff9b:')) return true; // NAT64 can reach v4 internals
  if (lower.startsWith('2001:db8:')) return true;
  return false;
}

export function isPrivateAddress(ip: string) {
  const kind = isIP(ip);
  if (kind === 4) return isPrivateV4(ip);
  if (kind === 6) return isPrivateV6(ip);
  return true;
}

/** Throws UnsafeUrlError unless the URL is http(s) on a standard port and resolves only to public IPs. */
export async function assertPublicUrl(input: string | URL): Promise<URL> {
  let url: URL;
  try {
    url = new URL(String(input));
  } catch {
    throw new UnsafeUrlError('Invalid URL');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new UnsafeUrlError('Only http and https URLs are allowed');
  if (url.username || url.password) throw new UnsafeUrlError('URLs with credentials are not allowed');
  if (url.port && url.port !== '80' && url.port !== '443') throw new UnsafeUrlError('Only ports 80 and 443 are allowed');

  const host = url.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (!host || host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) {
    throw new UnsafeUrlError('That address is not allowed');
  }

  if (isIP(host)) {
    if (isPrivateAddress(host)) throw new UnsafeUrlError('That address is not allowed');
    return url;
  }

  let addresses: { address: string }[];
  try {
    addresses = await lookup(host, { all: true, verbatim: true });
  } catch {
    throw new UnsafeUrlError(`Could not resolve ${host}`);
  }
  if (!addresses.length || addresses.some((a) => isPrivateAddress(a.address))) {
    throw new UnsafeUrlError('That address is not allowed');
  }
  return url;
}

/** fetch() that validates the URL and every redirect target. Same signature as fetch plus maxRedirects. */
export async function safeFetch(input: string | URL, init: RequestInit = {}, maxRedirects = 5): Promise<Response> {
  let current = await assertPublicUrl(input);
  let opts: RequestInit = { ...init, redirect: 'manual' };

  for (let hop = 0; hop <= maxRedirects; hop++) {
    const res = await fetch(current, opts);
    if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
      if (hop === maxRedirects) throw new UnsafeUrlError('Too many redirects');
      const next = new URL(res.headers.get('location') as string, current);
      current = await assertPublicUrl(next);
      // Like browsers: 303 (and 301/302 after POST) become GET without a body
      if (res.status === 303 || ((res.status === 301 || res.status === 302) && opts.method && opts.method !== 'GET')) {
        opts = { ...opts, method: 'GET', body: undefined };
      }
      continue;
    }
    // Expose the final URL like a normal redirected fetch would
    Object.defineProperty(res, 'url', { value: current.toString() });
    return res;
  }
  throw new UnsafeUrlError('Too many redirects');
}
