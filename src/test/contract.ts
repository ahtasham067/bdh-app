// Checks a request or an answer against the pinned contract (openapi/openapi.yaml, OpenAPI 3.1, so
// JSON Schema 2020-12): Ajv over the contract itself, so a body the app builds by hand can't drift
// from what the server accepts.
import { readFileSync } from 'node:fs';
import path from 'node:path';

import Ajv2020 from 'ajv/dist/2020';
import addFormats from 'ajv-formats';
import { parse } from 'yaml';

const contract = parse(readFileSync(path.join(__dirname, '../../openapi/openapi.yaml'), 'utf8')) as Record<string, unknown>;

// The contract isn't itself a schema (requestBody's `required: true`…): no meta-schema check; OpenAPI's
// own words (example, description, x-status) are ignored.
const ajv = new Ajv2020({ strict: false, allErrors: true, validateSchema: false });
// Formats are checked too (uri, email, date-time, uuid…), as the server promises them.
addFormats(ajv);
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

interface ContractResponse {
  content?: Record<string, unknown>;
}
type Operations = Record<string, { responses?: Record<string, ContractResponse | { $ref: string }> }>;

/** The contract's path templates (`/api/products/{id}`…). */
export const contractPaths = (): string[] => Object.keys((contract.paths ?? {}) as Record<string, unknown>);

/** Where a status's answer is described: its own entry, or the shared one its `$ref` names. */
function responseParts(apiPath: string, method: string, status: number): string[] {
  const parts = ['paths', apiPath, method.toLowerCase(), 'responses', String(status)];
  const entry = ((contract.paths as Record<string, Operations> | undefined)?.[apiPath]?.[method.toLowerCase()]?.responses ?? {})[String(status)];
  const ref = entry && '$ref' in entry ? entry.$ref : undefined;
  return typeof ref === 'string' && ref.startsWith('#/')
    ? ref
        .slice(2)
        .split('/')
        .map((part) => part.replace(/~1/g, '/').replace(/~0/g, '~'))
    : parts;
}

/** A status's answer in the contract (a shared `$ref` resolved), or undefined when the contract has none. */
export function contractResponse(apiPath: string, method: string, status: number): ContractResponse | undefined {
  let at: unknown = contract;
  for (const part of responseParts(apiPath, method, status)) at = at && typeof at === 'object' ? (at as Record<string, unknown>)[part] : undefined;
  return at && typeof at === 'object' ? (at as ContractResponse) : undefined;
}

/** Whether the contract has this method on this path. */
export const contractHasOperation = (apiPath: string, method: string): boolean =>
  Boolean((contract.paths as Record<string, Operations> | undefined)?.[apiPath]?.[method.toLowerCase()]);

/** What is wrong with an answer for this path, method and status ([] when it is valid). */
export function responseErrors(apiPath: string, method: string, status: number, body: unknown): string[] {
  return check([...responseParts(apiPath, method, status), 'content', 'application/json', 'schema'], body);
}
