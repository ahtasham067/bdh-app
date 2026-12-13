// The accessibility audit itself (src/test/a11y.ts): what it reports, and what it lets through.
import { cleanup, render, screen } from '@testing-library/react-native';
import { Pressable, Switch, Text, View } from 'react-native';

import { a11yProblems, renderedA11yProblems } from '@/test/a11y';

const press = () => undefined;

/** What the audit reports for the screen, which is then cleaned up: these screens are broken on purpose, and the global audit (jest.setup.ts) would fail them. */
async function auditAndClean(): Promise<string[]> {
  const problems = a11yProblems();
  await cleanup();
  return problems;
}

test('a control without a name, a role or a size of its own is reported', async () => {
  await render(
    <View>
      <Pressable onPress={press} style={{ minHeight: 48 }} accessibilityRole="button" />
      <Pressable onPress={press} style={{ minHeight: 48 }}>
        <Text>Save</Text>
      </Pressable>
      <Pressable onPress={press} accessibilityRole="button" accessibilityLabel="Open" />
    </View>,
  );
  expect(await auditAndClean()).toEqual(['<View without a name>: no accessible name', 'Save: no role', 'Open: no height or minHeight (target unknown)']);
});

test('a target under 48 × 48 is reported; a hitSlop counts towards it', async () => {
  await render(
    <View>
      <Pressable onPress={press} accessibilityRole="button" accessibilityLabel="Small" style={{ width: 44, height: 44 }} />
      <Pressable onPress={press} accessibilityRole="button" accessibilityLabel="Padded" hitSlop={2} style={{ width: 44, height: 44 }} />
      <Pressable onPress={press} accessibilityRole="button" accessibilityLabel="Slim" hitSlop={{ top: 5, bottom: 5 }} style={{ width: 30, minHeight: 38 }} />
    </View>,
  );
  expect(await auditAndClean()).toEqual(['Small: target 44 tall', 'Small: target 44 wide', 'Slim: target 30 wide']);
});

test('hidden controls, switches and links inside a sentence are not measured', async () => {
  await render(
    <View>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Pressable onPress={press} />
      </View>
      <Switch value onValueChange={press} accessibilityLabel="Order updates" />
      <Text>
        Read the{' '}
        <Text onPress={press} accessibilityRole="link">
          return policy
        </Text>
      </Text>
      <Text onPress={press}>Unlabelled link</Text>
    </View>,
  );
  expect(await auditAndClean()).toEqual(['Unlabelled link: no role']);
});

test('nothing rendered: nothing to audit', () => {
  expect(renderedA11yProblems()).toEqual([]);
  expect(screen).toBeDefined();
});
