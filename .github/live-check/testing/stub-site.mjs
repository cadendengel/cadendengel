// The content tests' view of testing/site.mjs: every page is also opened with an ad blocker, and these rules block
// nothing on it, so ok, fail and assertLoads are about the loads without one.
import assert from 'node:assert/strict';
import {
  allLoads, assertLoads as assertLines, assertOnlyReads, check as checkSite, fallbackList, good, normalLoads,
  startStub,
} from './site.mjs';

export { allLoads, assertOnlyReads, copy, good, scriptName, startStub, withHtml } from './site.mjs';

export const assertLoads = (lines, word, url, loads, output) =>
  assertLines(lines, word, url, normalLoads(loads), output);

export async function check(args, env) {
  const result = await checkSite(['--lists', fallbackList, ...args], env);
  const withoutBlocker = (lines) => lines.filter((line) => !/ px with an ad blocker(: |$)/.test(line));
  return { ...result, ok: withoutBlocker(result.ok), fail: withoutBlocker(result.fail) };
}

export async function assertFails(t, dir, loads, message, answer) {
  const stub = await startStub(t, dir, answer);
  const result = await check(['--dist', good, stub.url]);
  assert.equal(result.code, 1, result.output);
  assertLoads(result.fail, 'FAIL', stub.url, loads, result.output);
  assertLoads(result.ok, 'OK', stub.url, allLoads.filter((load) => !loads.includes(load)), result.output);
  for (const line of result.fail) assert.match(line, message);
  assert.equal(result.filesOk.length, 1, result.output);
  assertOnlyReads(stub);
  return result;
}
