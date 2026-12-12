// Checks a request or an answer against the pinned contract (openapi/openapi.yaml, OpenAPI 3.1, so
// JSON Schema 2020-12): Ajv over the contract itself, so a body the app builds by hand can't drift
// from what the server accepts.
import { readFileSync } from 'node:fs';
import path from 'node:path';

import Ajv2020 from 'ajv/dist/2020';
import { parse } from 'yaml';

const contract = parse(readFileSync(path.join(__dirname, '../../openapi/openapi.yaml'), 'utf8')) as Record<string, unknown>;

// The contract isn't itself a schema (requestBody's `required: true`…): no meta-schema check; OpenAPI's
// own words (example, description, x-status) are ignored.
const ajv = new Ajv2020({ strict: false, allErrors: true, validateSchema: false });
ajv.addSchema(contract, 'openapi');

const pointer = (parts: string[]) => parts.map((part) => part.replace(/~/g, '~0').replace(/\//g, '~1')).join('/');

function check(parts: string[], value: unknown): string[] {
  const validate = ajv.compile({ $ref: `openapi#/${pointer(parts)}` });
  return validate(value) ? [] : (validate.errors ?? []).map((error) => `${error.instancePath || '(body)'} ${error.message ?? ''}`.trim());
}

/** What is wrong with a request body for this path and method ([] when it is valid). */
export function requestErrors(apiPath: string, method: string, body: unknown): string[] {
  return check(['paths', apiPath, method.toLowerCase(), 'requestBody', 'content', 'application/json', 'schema'], body);
}

/** What is wrong with an answer for this path, method and status ([] when it is valid). */
export function responseErrors(apiPath: string, method: string, status: number, body: unknown): string[] {
  return check(['paths', apiPath, method.toLowerCase(), 'responses', String(status), 'content', 'application/json', 'schema'], body);
}
