import test from "node:test";
import assert from "node:assert/strict";
import { calendar, initial, markdown, stamp } from "../src/model.ts";
test("local reset does not repopulate samples", () =>
  assert.equal(initial(false).meetings.length, 0));
test("calendar imports future UTC times and defaults off", () => {
  const [e] = calendar(
    "BEGIN:VEVENT\r\nDTSTART:20991201T130000Z\r\nSUMMARY:Review\r\nEND:VEVENT",
  );
  assert.equal(e.auto, false);
  assert.equal(e.time, Date.UTC(2099, 11, 1, 13));
});
test("timestamp exports", () => {
  assert.equal(stamp(3661), "01:01:01");
  assert.match(markdown(initial().meetings[0]), /★ 00:04:12/);
});
