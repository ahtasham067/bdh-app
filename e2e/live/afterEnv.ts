// After every live test file: each answer it got from the stack fits the contract.
import { contractProblems } from './recorder';

afterAll(async () => {
  expect(await contractProblems()).toEqual([]);
});
