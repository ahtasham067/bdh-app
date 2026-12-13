// Every answer the test stack gives during a live run, checked against the pinned contract
// (openapi/openapi.yaml) with the unit tests' Ajv helper: the path is matched to its template, the
// status must be in the contract, and a JSON body must fit that status's schema.
import { env } from '@/config/env';
import { contractHasOperation, contractPaths, contractResponse, responseErrors } from '@/test/contract';

interface Answer {
  method: string;
  url: URL;
  status: number;
  contentType: string;
  /** The parsed JSON; undefined when the answer was empty, not JSON, or JSON that doesn't parse. */
  body: unknown;
}

/** Website APIs outside the app's contract: the pages the app opens call them, the app doesn't. */
const OUTSIDE_CONTRACT = new Set(['/api/track']);

// The most specific template first (the most fixed segments): `/api/products/by-slug/related` is a
// slug (`by-slug/{slug}`), not product "by-slug"'s related products (`{id}/related`).
const templates = contractPaths()
  .map((template) => ({
    template,
    fixed: template.split('/').filter((segment) => segment && !segment.startsWith('{')).length,
    pattern: new RegExp(`^${template.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\\?\{[^}]+\\?\}/g, '[^/]+')}$`),
  }))
  .sort((a, b) => b.fixed - a.fixed);

export function templateOf(pathname: string): string | null {
  return templates.find((entry) => entry.pattern.test(pathname))?.template ?? null;
}

let pending: Promise<Answer>[] = [];
const counts = new Map<string, number>();

/** How many answers `METHOD /path` has had in this file so far. */
export const answerCount = (method: string, pathname: string) => counts.get(`${method.toUpperCase()} ${pathname}`) ?? 0;

/** Keeps a copy of an answer from the API's address (control-server calls aren't recorded). */
export function record(method: string, url: string, response: Response): void {
  const where = new URL(url);
  if (!env.apiBaseUrl || where.origin !== new URL(env.apiBaseUrl).origin) return;
  const key = `${method.toUpperCase()} ${where.pathname}`;
  counts.set(key, (counts.get(key) ?? 0) + 1);
  const copy = response.clone();
  const contentType = copy.headers.get('content-type') ?? '';
  pending.push(
    (async () => {
      let body: unknown;
      try {
        const text = await copy.text();
        if (contentType.includes('json') && text) body = JSON.parse(text) as unknown;
      } catch {
        body = undefined; // unreadable or not JSON: reported below when the contract promises JSON
      }
      return { method: method.toUpperCase(), url: where, status: copy.status, contentType, body };
    })(),
  );
}

/**
 * What doesn't fit the contract among the answers recorded since the last call (then forgotten): a path,
 * method or status the contract doesn't have, an answer that isn't JSON where it promises JSON, or JSON
 * that doesn't fit its schema.
 */
export async function contractProblems(): Promise<string[]> {
  const answers = await Promise.all(pending.splice(0));
  const problems: string[] = [];
  for (const { method, url, status, contentType, body } of answers) {
    if (OUTSIDE_CONTRACT.has(url.pathname)) continue;
    const where = `${method} ${url.pathname} ${status}`;
    const template = templateOf(url.pathname);
    if (!template) {
      problems.push(`${where}: no such path in the contract`);
      continue;
    }
    if (!contractHasOperation(template, method)) {
      problems.push(`${where}: no ${method} on ${template} in the contract`);
      continue;
    }
    const response = contractResponse(template, method, status);
    if (!response) {
      problems.push(`${where}: status ${status} isn't in the contract for ${template}`);
      continue;
    }
    if (!response.content?.['application/json']) continue; // 204 and other answers without a body
    if (body === undefined) {
      problems.push(`${where}: not JSON (content-type ${contentType || 'none'}), the contract promises JSON`);
      continue;
    }
    for (const error of responseErrors(template, method, status, body)) problems.push(`${where}: ${error}`);
  }
  return problems;
}
