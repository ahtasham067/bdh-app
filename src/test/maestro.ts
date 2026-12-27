// The Maestro flows' static check (docs/plans/maestro-flows.md "The static check"). No device runs the
// flows here, so this finds what would fail first on a phone: a file that doesn't parse, another app id,
// a missing or unknown tag, a subflow or script that isn't there, an id that no screen gives, a text the
// app doesn't show, a variable npm run e2e:flows doesn't pass, airplane mode left on.
//
// The app's ids and texts come from its source (app/ and src/, not the tests), read with TypeScript's
// parser: every string, every JSX text, every template and every JSX element made of text and values
// (`Order #{order.id}`), whose values stand for any text. A flow's text is a regular expression for the
// whole text, as Maestro reads it; it must match a string of the app, a word of the API's description
// (openapi.yaml), a value the stack serves (the seed's names, given by the caller) or a value the flows
// type. A text that only a template gives is tried as the plain text it would show ('Cart, 2 items').
// A template counts when it has words of its own and starts or ends with some of them.
// What it can't see: a text is checked against the whole app, not the screen the flow is on (a renamed
// "Continue shopping" on one screen passes while another screen still shows it), and timing or layout.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';

import ts from 'typescript';
import { parseAllDocuments } from 'yaml';

export const KNOWN_TAGS = ['smoke', 'smoke-dev', 'stack', 'writes', 'cities', 'offline'] as const;
/** Tags that need the test stack: a flow with one of them also has `stack`. */
const NEEDS_STACK = ['writes', 'cities', 'offline'];

export interface AppSource {
  /** Written-out testIDs. */
  ids: Set<string>;
  /** testIDs made by a template (`product-card-${id}`), as patterns. */
  idPatterns: RegExp[];
  /** The tab bar's ids (`tab-` and each tab's label, lower case). */
  tabIds: Set<string>;
  /** Every string and JSX text. */
  texts: Set<string>;
  /** Texts made by a template or by JSX with values, as patterns. */
  textPatterns: RegExp[];
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const ANY = '[\\s\\S]*';
const letters = (text: string) => (text.match(/\p{L}/gu) ?? []).length;
/** A template counts only with some words of its own: `${a} ${b}` would match nearly anything. */
const MIN_LETTERS = 3;

/** JSX text as React shows it: lines trimmed, blank lines dropped, the rest joined by spaces. */
function jsxText(raw: string): string {
  if (!raw.includes('\n')) return raw;
  return raw
    .split('\n')
    .map((line, at, lines) => (at === 0 ? line.trimEnd() : at === lines.length - 1 ? line.trimStart() : line.trim()))
    .filter((line) => line.trim().length > 0)
    .join(' ');
}

/** The string literals inside an expression (`cond ? 'item' : 'items'`). */
function literalsIn(node: ts.Node): string[] {
  const found: string[] = [];
  const visit = (child: ts.Node) => {
    if (ts.isStringLiteral(child) || ts.isNoSubstitutionTemplateLiteral(child)) found.push(child.text);
    ts.forEachChild(child, visit);
  };
  visit(node);
  return found;
}

interface Shown {
  pattern: string;
  /** The words it always shows: what makes a template specific enough to count. */
  words: string;
}

/**
 * A value inside a template or JSX: a string as written, a choice between strings (`one ? 'item' :
 * 'items'`) as either, a template inside as its own pattern, anything else as any text.
 */
function valuePattern(node: ts.Node): Shown {
  if (ts.isParenthesizedExpression(node)) return valuePattern(node.expression);
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return { pattern: escape(node.text), words: node.text };
  if (ts.isTemplateExpression(node)) return templatePattern(node);
  if (ts.isConditionalExpression(node)) {
    const [yes, no] = [valuePattern(node.whenTrue), valuePattern(node.whenFalse)];
    return { pattern: `(?:${yes.pattern}|${no.pattern})`, words: letters(yes.words) <= letters(no.words) ? yes.words : no.words };
  }
  return { pattern: ANY, words: '' };
}

function templatePattern(node: ts.TemplateExpression): Shown {
  let pattern = escape(node.head.text);
  let words = node.head.text;
  for (const span of node.templateSpans) {
    const value = valuePattern(span.expression);
    pattern += value.pattern + escape(span.literal.text);
    words += value.words + span.literal.text;
  }
  return { pattern, words };
}

function sourceFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === '__tests__' || entry.name === 'node_modules' ? [] : sourceFiles(path);
    return /\.tsx?$/.test(entry.name) && !/\.(test|d)\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

/**
 * Reads the app's ids and texts from its source. `skip` leaves folders out (the test helpers' strings are
 * not the app's); `tabBar` is the file whose TABS labels make the `tab-…` ids.
 */
export function readAppSource(dirs: string[], options: { skip?: string[]; tabBar?: string } = {}): AppSource {
  const skip = (options.skip ?? []).map((dir) => resolve(dir) + sep);
  const source: AppSource = { ids: new Set(), idPatterns: [], tabIds: new Set(), texts: new Set(), textPatterns: [] };
  const addText = (text: string) => {
    const shown = text.trim();
    if (shown) source.texts.add(shown);
  };
  // A template counts when it has words of its own and starts or ends with some text: `${a} and ${b}`
  // would match most sentences.
  const addPattern = (pattern: string, words: string) => {
    const shown = pattern.trim();
    if (letters(words) >= MIN_LETTERS && !(shown.startsWith(ANY) && shown.endsWith(ANY))) source.textPatterns.push(new RegExp(`^${shown}$`, 'u'));
  };
  const addId = (node: ts.Expression) => {
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) source.ids.add(node.text);
    else if (ts.isTemplateExpression(node)) source.idPatterns.push(new RegExp(`^${templatePattern(node).pattern}$`));
    else for (const literal of literalsIn(node)) source.ids.add(literal);
  };

  for (const file of dirs.flatMap(sourceFiles)) {
    if (skip.some((dir) => resolve(file).startsWith(dir))) continue;
    const text = readFileSync(file, 'utf8');
    const tree = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const visit = (node: ts.Node) => {
      if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) addText(node.text);
      else if (ts.isJsxText(node)) addText(jsxText(node.text));
      else if (ts.isTemplateExpression(node)) {
        const { pattern, words } = templatePattern(node);
        addPattern(pattern, words);
      } else if (ts.isJsxElement(node)) {
        const parts = node.children.filter((child) => !(ts.isJsxText(child) && child.containsOnlyTriviaWhiteSpaces));
        const mixed = parts.length > 1 && parts.every((child) => ts.isJsxText(child) || (ts.isJsxExpression(child) && child.expression));
        if (mixed && parts.some((child) => ts.isJsxText(child))) {
          const shown = parts.map((child) =>
            ts.isJsxText(child) ? { pattern: escape(jsxText(child.text)), words: child.text } : valuePattern((child as ts.JsxExpression).expression!),
          );
          const pattern = shown.map((part) => part.pattern).join('');
          const words = shown.map((part) => part.words).join('');
          addPattern(pattern, words);
        }
      }
      if (ts.isJsxAttribute(node) && node.name.getText() === 'testID' && node.initializer) {
        if (ts.isStringLiteral(node.initializer)) source.ids.add(node.initializer.text);
        else if (ts.isJsxExpression(node.initializer) && node.initializer.expression) addId(node.initializer.expression);
      }
      if (ts.isPropertyAssignment(node) && node.name.getText() === 'testID') addId(node.initializer);
      ts.forEachChild(node, visit);
    };
    visit(tree);

    if (options.tabBar && resolve(file) === resolve(options.tabBar)) {
      for (const match of text.matchAll(/\blabel: '([^']+)'/g)) source.tabIds.add(`tab-${match[1].toLowerCase()}`);
    }
  }
  return source;
}

/** The quoted words of the API's description: the server's messages ("Invalid email/phone number or password"). */
export function apiWords(openapi: string): string[] {
  return [...openapi.matchAll(/"([^"\n]{3,})"/g)].map((match) => match[1]);
}

export interface FlowCheck {
  /** The maestro/ folder. */
  dir: string;
  appId: string;
  source: AppSource;
  /** Variables npm run e2e:flows passes (maestro/stack.json "env"). */
  env: string[];
  /** Texts the stack serves: the seed's names, the test cities, the prices the flows look for. */
  served: string[];
  /** The subflow every offline flow runs when it ends. */
  online: string;
}

type Command = unknown;
type Selector = string | Record<string, unknown>;

/** Upper-case names a flow's JavaScript may use that are not variables. */
const JS_GLOBALS = ['JSON', 'URL'];
const SELECTOR_KEYS = ['childOf', 'below', 'above', 'leftOf', 'rightOf', 'containsChild'];
const REGEX_SIGNS = /[\\^$.|?*+()[\]{}]/;

/** The plain text a flow's pattern stands for, when it is one: escapes undone, `\d+` a digit. */
function plainText(pattern: string): string | null {
  const plain = pattern.replace(/\\d\+/g, '1').replace(/\\(.)/g, '$1');
  const left = pattern.replace(/\\d\+/g, '').replace(/\\./g, '');
  return REGEX_SIGNS.test(left) ? null : plain;
}

function yamlFiles(dir: string): string[] {
  const entries = readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1));
  return entries.flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return yamlFiles(path);
    return entry.name.endsWith('.yaml') ? [path] : [];
  });
}

/** Every problem of the flows under `dir`; none when they are fine. */
export function checkFlows(check: FlowCheck): string[] {
  const problems: string[] = [];
  const files = yamlFiles(check.dir);
  const parsed = new Map<string, { config: Record<string, unknown>; commands: Command[] }>();

  for (const file of files) {
    const name = relative(check.dir, file);
    const documents = parseAllDocuments(readFileSync(file, 'utf8'));
    const list = Array.isArray(documents) ? documents : [documents];
    const errors = list.flatMap((document) => document.errors);
    if (errors.length > 0) {
      problems.push(`${name}: doesn't parse: ${errors[0].message.split('\n')[0]}`);
      continue;
    }
    if (name === 'config.yaml') continue;
    if (list.length !== 2) {
      problems.push(`${name}: a flow is two documents (its config, ---, its commands); this has ${list.length}`);
      continue;
    }
    const config = (list[0].toJS() ?? {}) as Record<string, unknown>;
    const commands = list[1].toJS() as unknown;
    if (!Array.isArray(commands)) {
      problems.push(`${name}: the commands are not a list`);
      continue;
    }
    parsed.set(file, { config, commands });
  }

  // Values the flows type count as texts the app can show (the name typed, then shown on Account).
  const typed: RegExp[] = [];
  const typedOf = (commands: Command[]) => {
    for (const command of walk(commands)) {
      const value = (command as Record<string, unknown>)?.inputText;
      if (typeof value !== 'string') continue;
      // A value that is only a variable (`${output.email}`) says nothing about what the app shows.
      const written = value.split(/\$\{[^}]*\}/);
      if (letters(written.join('')) >= MIN_LETTERS) typed.push(new RegExp(`^${written.map(escape).join(ANY)}$`));
    }
  };
  for (const { config, commands } of parsed.values()) {
    typedOf(commands);
    for (const hook of ['onFlowStart', 'onFlowComplete']) if (Array.isArray(config[hook])) typedOf(config[hook] as Command[]);
  }
  const served = new Set(check.served);
  const literals = [...check.source.texts, ...served];

  const textProblem = (text: string): string | null => {
    let pattern: RegExp;
    try {
      // Without the `u` flag, as Java's regular expressions (Maestro's) accept escapes like `\#`.
      pattern = new RegExp(`^(?:${text})$`);
    } catch {
      return `text '${text}' is no valid regular expression`;
    }
    if (literals.some((literal) => pattern.test(literal))) return null;
    const plain = plainText(text);
    if (plain !== null && [...check.source.textPatterns, ...typed].some((template) => template.test(plain))) return null;
    return `text '${text}' is in no string of app/ or src/, the API or the stack's data`;
  };
  const idProblem = (id: string): string | null => {
    if (REGEX_SIGNS.test(id)) return `id '${id}' is a pattern: write the testID out`;
    if (id.startsWith('tab-')) return check.source.tabIds.has(id) ? null : `id '${id}' is no tab of the tab bar`;
    if (check.source.ids.has(id) || check.source.idPatterns.some((pattern) => pattern.test(id))) return null;
    return `id '${id}' is no testID in app/ or src/`;
  };
  const selectorProblems = (selector: Selector): string[] => {
    if (typeof selector === 'string') return [textProblem(selector)].filter((problem): problem is string => problem !== null);
    const found: string[] = [];
    if (typeof selector.text === 'string') found.push(textProblem(selector.text) ?? '');
    if (typeof selector.id === 'string') found.push(idProblem(selector.id) ?? '');
    for (const key of SELECTOR_KEYS) if (selector[key] && typeof selector[key] === 'object') found.push(...selectorProblems(selector[key] as Selector));
    return found.filter(Boolean);
  };

  for (const [file, { config, commands }] of parsed) {
    const name = relative(check.dir, file);
    const top = dirname(file) === resolve(check.dir) || dirname(file) === check.dir;
    const say = (problem: string) => problems.push(`${name}: ${problem}`);

    if (config.appId !== check.appId) say(`appId is ${JSON.stringify(config.appId)}, not ${check.appId}`);
    const tags = Array.isArray(config.tags) ? (config.tags as unknown[]) : [];
    if (top) {
      if (tags.length === 0) say('a flow has tags (README "Maestro flows")');
      for (const tag of tags) if (!(KNOWN_TAGS as readonly unknown[]).includes(tag)) say(`unknown tag ${JSON.stringify(tag)}`);
      for (const tag of NEEDS_STACK) if (tags.includes(tag) && !tags.includes('stack')) say(`a flow tagged ${tag} is tagged stack too`);
    } else if (tags.length > 0) say('a subflow has no tags: only the flows at the top are chosen by tag');

    const hooks = ['onFlowStart', 'onFlowComplete'].flatMap((hook) => (Array.isArray(config[hook]) ? (config[hook] as Command[]) : []));
    const all = [...walk(commands), ...walk(hooks)];
    for (const command of all) {
      if (typeof command !== 'object' || command === null) continue;
      const entries = Object.entries(command as Record<string, unknown>);
      if (entries.length !== 1) {
        say(`a command has one name: ${JSON.stringify(command)}`);
        continue;
      }
      const [[kind, value]] = entries;
      const options = (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>;
      const selector = typeof value === 'string' || (typeof value === 'object' && value !== null) ? (value as Selector) : null;
      if (['tapOn', 'doubleTapOn', 'longPressOn', 'assertVisible', 'assertNotVisible', 'copyTextFrom'].includes(kind)) {
        if (selector === null) say(`${kind} names nothing`);
        else for (const problem of selectorProblems(selector)) say(problem);
      }
      if (kind === 'extendedWaitUntil')
        for (const key of ['visible', 'notVisible']) if (options[key]) for (const problem of selectorProblems(options[key] as Selector)) say(problem);
      if (kind === 'scrollUntilVisible' && options.element) for (const problem of selectorProblems(options.element as Selector)) say(problem);
      if (kind === 'runFlow' && options.when && typeof options.when === 'object') {
        const when = options.when as Record<string, unknown>;
        for (const key of ['visible', 'notVisible']) if (when[key]) for (const problem of selectorProblems(when[key] as Selector)) say(problem);
      }
      const target = ['runFlow', 'runScript', 'retry'].includes(kind) ? (typeof value === 'string' ? value : options.file) : undefined;
      if (typeof target === 'string' && !existsSync(join(dirname(file), target))) say(`${kind} ${target}: no such file`);
    }

    const text = readFileSync(file, 'utf8');
    for (const match of text.matchAll(/\$\{([^}]*)\}/g)) {
      const code = match[1].replace(/'[^']*'|"[^"]*"/g, '');
      for (const variable of (code.match(/(?<![\w.$])[A-Z][A-Z0-9_]+\b/g) ?? []).filter((name) => !JS_GLOBALS.includes(name)))
        if (!check.env.includes(variable)) say(`\${${variable}} is not passed by npm run e2e:flows (maestro/stack.json "env")`);
    }

    const offline = all.some((command) => (command as Record<string, unknown>)?.setAirplaneMode === 'enabled');
    if (offline) {
      if (!top || !tags.includes('offline')) say('turns airplane mode on, so it is a flow tagged offline');
      const complete = Array.isArray(config.onFlowComplete) ? walk(config.onFlowComplete as Command[]) : [];
      const restores = complete.some((command) => {
        const runFlow = (command as Record<string, unknown>)?.runFlow;
        const target = typeof runFlow === 'string' ? runFlow : (runFlow as Record<string, unknown> | undefined)?.file;
        return typeof target === 'string' && resolve(dirname(file), target) === resolve(check.online);
      });
      if (!restores) say(`turns airplane mode on, so its onFlowComplete runs ${relative(check.dir, check.online)}, passed or failed`);
    }
  }
  return problems;
}

/** Every command, with the ones inside runFlow, retry and repeat. */
function walk(commands: Command[]): Command[] {
  return commands.flatMap((command) => {
    if (typeof command !== 'object' || command === null) return [command];
    const value = Object.values(command as Record<string, unknown>)[0];
    const inner =
      typeof value === 'object' && value !== null && Array.isArray((value as Record<string, unknown>).commands)
        ? walk((value as Record<string, unknown>).commands as Command[])
        : [];
    return [command, ...inner];
  });
}
