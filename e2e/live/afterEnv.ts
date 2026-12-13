// After every live test file: each answer it got from the stack fits the contract. This hook is
// declared before the file's own, so it runs first: a file's own afterAll makes no API call (it would
// go unchecked), and every request a test starts is awaited in that test.
import { contractProblems } from './recorder';

afterAll(async () => {
  expect(await contractProblems()).toEqual([]);
});
