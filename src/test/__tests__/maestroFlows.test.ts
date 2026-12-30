// The Maestro flows, checked without a device (src/test/maestro.ts; docs/plans/maestro-flows.md). The
// flows themselves are not run here: no phone or emulator (README "Maestro flows").
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { errorMessage } from '@/lib/client/errors';
import { formatCurrency } from '@/lib/currency';
import { apiWords, checkFlows, readAppSource, type FlowCheck } from '@/test/maestro';

const ROOT = join(__dirname, '..', '..', '..');
const MAESTRO = join(ROOT, 'maestro');
const stack = JSON.parse(readFileSync(join(MAESTRO, 'stack.json'), 'utf8')) as {
  env: string[];
  deliveryCharge: number;
  cities: { id: string; name: string }[];
};

/** What the website's seed (supabase/seed.sql) and the stack serve that the flows look for. */
const SEEDED = ['Stationery', 'General Store', 'Blue Ball Pen', 'Red Notebook'];
/**
 * The server's messages (the words in openapi.yaml's descriptions) as the app shows them: through the
 * website's errorMessage, which makes each a sentence ("Invalid email/phone number or password.").
 */
const SERVER_WORDS = apiWords(readFileSync(join(ROOT, 'openapi', 'openapi.yaml'), 'utf8')).map((words) =>
  errorMessage(400, { error: words }, { action: 'continue' }),
);

/** Pages outside the app the payment flow passes: the PayFast mock's, the website's way back, Chrome's first run. */
const OTHER_PAGES = ['PayFast sandbox (mock)', 'Pay', 'Decline', 'Back to the BDH app', 'Use without an account'];

const appSource = readAppSource([join(ROOT, 'app'), join(ROOT, 'src')], {
  skip: [join(ROOT, 'src', 'test')],
  tabBar: join(ROOT, 'src', 'components', 'TabBar.tsx'),
});

function realCheck(): FlowCheck {
  return {
    dir: MAESTRO,
    appId: 'pk.bdh.app',
    source: appSource,
    env: stack.env,
    served: [
      ...SEEDED,
      ...stack.cities.map((city) => city.name),
      // The flat charge npm run e2e:flows sets for the flows tagged cities (POST /delivery/flat).
      formatCurrency(stack.deliveryCharge),
      ...SERVER_WORDS,
      ...OTHER_PAGES,
    ],
    online: join(MAESTRO, 'subflows', 'online.yaml'),
  };
}

test('the flows parse, name the app, and use only ids, texts, files and variables that exist', () => {
  expect(checkFlows(realCheck())).toEqual([]);
});

test("the server's words count as the app shows them, not as the API writes them", () => {
  expect(SERVER_WORDS).toContain('Invalid email/phone number or password.');
  expect(SERVER_WORDS).not.toContain('Invalid email/phone number or password');
  expect(formatCurrency(stack.deliveryCharge)).toBe('₨250');
});

test('the app id is the one app.config.ts builds', () => {
  const config = readFileSync(join(ROOT, 'app.config.ts'), 'utf8');
  expect(config).toContain("bundleIdentifier: 'pk.bdh.app'");
  expect(config).toContain("package: 'pk.bdh.app'");
});

test('npm run e2e:flows reads the variables it passes from maestro/stack.json, and the README lists every flow', () => {
  expect(readFileSync(join(ROOT, 'scripts', 'e2e-flows.mjs'), 'utf8')).toContain("'maestro', 'stack.json'");
  expect(JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).scripts['e2e:flows']).toBe('node scripts/e2e-flows.mjs');
  const readme = readFileSync(join(ROOT, 'README.md'), 'utf8');
  const flows = readdirSync(MAESTRO).filter((file) => file.endsWith('.yaml') && file !== 'config.yaml');
  expect(flows.length).toBeGreaterThan(5);
  for (const name of flows) expect(readme).toContain(`maestro/${name}`);
});

describe('the check finds what would fail on a phone', () => {
  let dir: string;
  const write = (path: string, text: string) => {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  };
  const SCREEN = `
    import { Text, View } from 'react-native';
    export function Hello({ id, count }: { id: number; count: number }) {
      return (
        <View testID="screen-hello">
          <Text>Hello there</Text>
          <Text testID={\`row-\${id}\`}>Order #{id}</Text>
          <Text accessibilityLabel={\`Basket, \${count} \${count === 1 ? 'thing' : 'things'}\`}>x</Text>
        </View>
      );
    }
  `;
  const TABS = `export const TABS = [{ route: '(home)', label: 'Home' }, { route: '(cart)', label: 'Cart' }];`;
  const ONLINE = 'appId: pk.bdh.app\n---\n- setAirplaneMode: disabled\n';
  const flow = (body: string, head = 'tags:\n  - stack\n') => `appId: pk.bdh.app\n${head}---\n${body}`;

  const check = (): string[] => {
    const source = readAppSource([join(dir, 'src')], { tabBar: join(dir, 'src', 'TabBar.tsx') });
    return checkFlows({
      dir: join(dir, 'maestro'),
      appId: 'pk.bdh.app',
      source,
      env: ['METRO_URL'],
      served: ['Blue Ball Pen'],
      online: join(dir, 'maestro', 'subflows', 'online.yaml'),
    });
  };

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'maestro-check-'));
    write('src/Hello.tsx', SCREEN);
    write('src/TabBar.tsx', TABS);
    write('maestro/subflows/online.yaml', ONLINE);
    write('maestro/subflows/start.yaml', 'appId: pk.bdh.app\n---\n- launchApp\n');
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  test('a flow that is right passes', () => {
    write(
      'maestro/hello.yaml',
      flow(`- runFlow: subflows/start.yaml
- tapOn:
    id: tab-home
- assertVisible:
    id: screen-hello
- assertVisible:
    id: row-7
- assertVisible: Hello there
- assertVisible: 'Order #\\d+'
- assertVisible: Basket, 2 things
- assertVisible: Blue Ball Pen
- inputText: Typed here
- assertVisible: Typed here
- openLink: x://?u=\${encodeURIComponent(METRO_URL)}
- evalScript: \${output.FOO = JSON.stringify(1)}
- assertVisible: 'Order \\#7'
`),
    );
    expect(check()).toEqual([]);
  });

  test.each([
    ['an id no screen gives', '- assertVisible:\n    id: screen-gone\n', "id 'screen-gone' is no testID"],
    ['an id written as a pattern', '- assertVisible:\n    id: row-.*\n', "id 'row-.*' is a pattern"],
    ['a tab that is not one', '- tapOn:\n    id: tab-search\n', "id 'tab-search' is no tab"],
    ['a renamed text', '- assertVisible: Hello their\n', "text 'Hello their' is in no string"],
    ['a text no template gives', '- assertVisible: Basket, 2\n', "text 'Basket, 2' is in no string"],
    ['a text in a condition', '- runFlow:\n    when:\n      visible: Gone\n    commands:\n      - back\n', "text 'Gone' is in no string"],
    ['a text it waits for', '- extendedWaitUntil:\n    visible: Gone\n    timeout: 10\n', "text 'Gone' is in no string"],
    ['a text it scrolls to', '- scrollUntilVisible:\n    element:\n      text: Gone\n', "text 'Gone' is in no string"],
    ['a text that must not show', '- assertNotVisible: Gone\n', "text 'Gone' is in no string"],
    ['a missing subflow', '- runFlow: subflows/gone.yaml\n', 'runFlow subflows/gone.yaml: no such file'],
    ['a missing script', '- runScript: scripts/gone.js\n', 'runScript scripts/gone.js: no such file'],
    ['a variable the runner does not pass', '- inputText: ${PASSWORD}\n', '${PASSWORD} is not passed'],
  ])('%s', (_, body, problem) => {
    write('maestro/hello.yaml', flow(body));
    expect(check()).toEqual([expect.stringContaining(problem)]);
  });

  test('a flow without tags, with an unknown one, or tagged writes without stack', () => {
    write('maestro/a.yaml', flow('- launchApp\n', ''));
    write('maestro/b.yaml', flow('- launchApp\n', 'tags:\n  - stack\n  - nightly\n'));
    write('maestro/c.yaml', flow('- launchApp\n', 'tags:\n  - writes\n'));
    expect(check()).toEqual([
      expect.stringMatching(/^a\.yaml: a flow has tags/),
      expect.stringMatching(/^b\.yaml: unknown tag "nightly"/),
      expect.stringMatching(/^c\.yaml: a flow tagged writes is tagged stack too/),
    ]);
  });

  test('a subflow with tags, another app id, a file that does not parse', () => {
    write('maestro/subflows/start.yaml', 'appId: pk.bdh.app\ntags:\n  - stack\n---\n- launchApp\n');
    write('maestro/a.yaml', flow('- launchApp\n').replace('pk.bdh.app', 'pk.other'));
    write('maestro/b.yaml', 'appId: pk.bdh.app\n---\n- tapOn: [unclosed\n');
    expect(check()).toEqual([
      expect.stringMatching(/^b\.yaml: doesn't parse/),
      expect.stringMatching(/^a\.yaml: appId is "pk\.other"/),
      expect.stringMatching(/^subflows\/start\.yaml: a subflow has no tags/),
    ]);
  });

  test('airplane mode on: only in a flow tagged offline, which turns it off when it ends', () => {
    write('maestro/a.yaml', flow('- setAirplaneMode: enabled\n'));
    write('maestro/b.yaml', flow('- setAirplaneMode: enabled\n', 'tags:\n  - stack\n  - offline\n'));
    write('maestro/c.yaml', flow('- setAirplaneMode: enabled\n', 'tags:\n  - stack\n  - offline\nonFlowComplete:\n  - runFlow: subflows/online.yaml\n'));
    write('maestro/subflows/off.yaml', 'appId: pk.bdh.app\n---\n- setAirplaneMode: enabled\n');
    expect(check()).toEqual([
      expect.stringMatching(/^a\.yaml: turns airplane mode on, so it is a flow tagged offline/),
      expect.stringMatching(/^a\.yaml: turns airplane mode on, so its onFlowComplete runs/),
      expect.stringMatching(/^b\.yaml: turns airplane mode on, so its onFlowComplete runs/),
      expect.stringMatching(/^subflows\/off\.yaml: turns airplane mode on, so it is a flow tagged offline/),
      expect.stringMatching(/^subflows\/off\.yaml: turns airplane mode on, so its onFlowComplete runs/),
    ]);
  });
});
