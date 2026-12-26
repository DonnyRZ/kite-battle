import { test } from "node:test";
import assert from "node:assert/strict";
import { bindBack } from "../web/ui/back.js";

function setup(native = false, previous = 0) {
  const host = new EventTarget();
  host.location = {
    origin: native ? "https://localhost" : "https://kite-battle.my.id",
  };
  const actions = [];
  if (native) host.KiteAndroid = { exit: () => actions.push("exit") };
  const stack = Array(previous + 1).fill(null);
  let index = previous;
  host.history = {
    get state() {
      return stack[index];
    },
    get length() {
      return stack.length;
    },
    replaceState(state) {
      stack[index] = state;
    },
    pushState(state) {
      stack.splice(++index, Infinity, state);
    },
    go(delta) {
      index += delta;
      const e = new Event("popstate");
      host.dispatchEvent(Object.assign(e, { state: stack[index] }));
    },
  };
  const layers = ["menu", "modal"];
  const leave = bindBack(
    {
      back: () => {
        if (!layers.length) return false;
        actions.push(layers.pop());
        return true;
      },
      confirmExit: () => actions.push("confirm"),
      onRelease: () => actions.push("release"),
    },
    host,
  );
  const click = () => host.dispatchEvent(new Event("click"));
  return { host, actions, click, leave };
}

test("Android Back closes the top layer and needs explicit confirmation before exit", () => {
  const { host, actions, leave, click } = setup(true);
  click();
  for (let i = 0; i < 3; i++)
    assert.equal(
      host.dispatchEvent(new Event("kite:back", { cancelable: true })),
      false,
    );
  assert.deepEqual(actions, ["modal", "menu", "confirm"]);
  assert.equal(host.history.length, 1);
  leave();
  assert.equal(actions.at(-1), "exit");
});
test("Web Back reuses one entry and restores the previous site on confirmed exit", () => {
  const { host, actions, click, leave } = setup(false, 1);
  for (let i = 0; i < 20; i++) click();
  for (let i = 0; i < 3; i++) host.history.go(-1);
  assert.deepEqual(actions, ["modal", "menu", "confirm"]);
  assert.equal(host.history.length, 3);
  leave();
  assert.equal(host.history.state, null);
});
test("A directly opened tab releases Back to the OS until the next interaction", () => {
  const { host, actions, click, leave } = setup();
  click();
  for (let i = 0; i < 3; i++) host.history.go(-1);
  leave();
  assert.deepEqual(actions, ["modal", "menu", "confirm", "release"]);
  assert.equal(host.history.state.kite, "base");
  click();
  assert.equal(host.history.state.kite, "playing");
  assert.equal(host.history.length, 2);
});
