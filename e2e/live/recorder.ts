// Every answer the test stack gives during a live run, checked against the pinned contract
// (openapi/openapi.yaml) with the unit tests' Ajv helper: the path is matched to its template, the
// status must be in the contract, and a JSON body must fit that status's schema.
import { env } from '@/config/env';
import { contractHasOperation, contractPaths, contractResponse, responseErrors } from '@/test/contract';

interface Answer {
  method: string;
  url: URL;
  status: number;
  body: unknown;
}

/** Website APIs outside the app's contract: the pages the app opens call them, the app doesn't. */
const OUTSIDE_CONTRACT = new Set(['/api/track']);

// Templates with fewer parameters first, so /api/products/by-slug/{slug} wins over /api/products/{id}.
const templates = contractPaths()
  .map((template) => ({
    template,
    params: (template.match(/\{/g) ?? []).length,
    pattern: new RegExp(`^${template.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\\?\{[^}]+\\?\}/g, '[^/]+')}$`),
  }))
  .sort((a, b) => a.params - b.params);

export function templateOf(pathname: string): string | null {
  return templates.find((entry) => entry.pattern.test(pathname))?.template ?? null;
}

let pending: Promise<Answer | null>[] = [];

/** Keeps a copy of an answer from the API's address (control-server calls aren't recorded). */
export function record(method: string, url: string, response: Response): void {
  const where = new URL(url);
  if (!env.apiBaseUrl || where.origin !== new URL(env.apiBaseUrl).origin) return;
  const copy = response.clone();
  pending.push(
    (async () => {
      const type = copy.headers.get('content-type') ?? '';
      const text = await copy.text();
      let body: unknown;
      if (type.includes('json') && text) body = JSON.parse(text) as unknown;
      return { method: method.toUpperCase(), url: where, status: copy.status, body };
    })().catch(() => null),
  );
}

/** What doesn't fit the contract among the answers recorded since the last call (then forgotten). */
export async function contractProblems(): Promise<string[]> {
  const answers = (await Promise.all(pending.splice(0))).filter((answer): answer is Answer => answer !== null);
  const problems: string[] = [];
  for (const { method, url, status, body } of answers) {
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
    if (body === undefined || !response.content?.['application/json']) continue;
    for (const error of responseErrors(template, method, status, body)) problems.push(`${where}: ${error}`);
  }
  return problems;
}
