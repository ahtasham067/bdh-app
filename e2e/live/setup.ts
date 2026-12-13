// Before every live test file: Node's own fetch API back on the global scope (e2e/live/environment.js
// kept it), with every answer from the API recorded for the contract check (e2e/live/recorder.ts).
import { record } from './recorder';

type FetchApi = { fetch: typeof fetch; Request: typeof Request; Response: typeof Response; Headers: typeof Headers };
const node = (globalThis as unknown as { __nodeFetch: FetchApi }).__nodeFetch;

const define = (name: string, value: unknown) => Object.defineProperty(globalThis, name, { value, writable: true, configurable: true, enumerable: true });

define('Request', node.Request);
define('Response', node.Response);
define('Headers', node.Headers);
define('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
  const request = new node.Request(input, init);
  const response = await node.fetch(request);
  record(request.method, request.url, response);
  return response;
});
