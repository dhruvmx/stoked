import test from "node:test";
import assert from "node:assert/strict";
import {
  authenticate,
  envelope,
  makeSpace,
  seal,
  unlock,
} from "../src/vault.ts";
test("account unlock, wrong password, workspace and key isolation", async () => {
  const s = await authenticate(
    "Owner@example.test",
    "correct passphrase",
    null,
    "Home",
  );
  const a = s.account.spaces[0],
    b = makeSpace("Studio");
  a.keys.OpenAI = "fake-key-for-test";
  s.account.spaces.push(b);
  const encoded = await envelope(s);
  assert.ok(!encoded.includes(a.keys.OpenAI));
  await assert.rejects(
    authenticate(s.account.email, "wrong password", encoded),
  );
  const unlocked = await authenticate(
    "OWNER@example.test",
    "correct passphrase",
    encoded,
  );
  assert.deepEqual(s.account, unlocked.account);
  assert.equal(unlocked.account.spaces[1].keys.OpenAI, undefined);
  const box = await seal(s.key, a.id, "secret meeting");
  await assert.rejects(unlock(s.key, b.id, box));
  assert.equal(await unlock(unlocked.key, a.id, box), "secret meeting");
  await assert.rejects(
    authenticate(s.account.email, "correct passphrase", encoded, "Hijack"),
  );
});
