import test from "node:test";
import assert from "node:assert/strict";

// settings.js 只依赖全局 API，Node 里用最小桩即可覆盖「未配置 / 不支持」两条退路
const mem = new Map();
globalThis.localStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => mem.set(k, String(v)),
  removeItem: (k) => mem.delete(k),
};

const settings = await import("../src/kernel/settings.js");

test("目录设置：默认为空，非法 JSON 不抛异常", () => {
  mem.clear();
  assert.deepEqual(settings.dirNames(), {});
  assert.equal(settings.hasDir("image"), false);
  mem.set("dl:dirs", "{{bad json");
  assert.deepEqual(settings.dirNames(), {});
});

test("目录设置：分别记录图片/视频目录名", () => {
  mem.clear();
  mem.set("dl:dirs", JSON.stringify({ image: "抖音图片", video: "抖音视频" }));
  assert.equal(settings.hasDir("image"), true);
  assert.equal(settings.hasDir("video"), true);
  assert.equal(settings.dirNames().video, "抖音视频");
  assert.equal(settings.dirLabel("image"), "图片");
  assert.equal(settings.dirLabel("video"), "视频");
});

test("目录设置：没有 showDirectoryPicker 时判定为不支持", () => {
  const saved = globalThis.showDirectoryPicker;
  delete globalThis.showDirectoryPicker;
  assert.equal(settings.dirApiSupported(), false);
  globalThis.showDirectoryPicker = saved;
});

test("目录设置：未配置时不申请权限、也不返回写入器", async () => {
  mem.clear();
  const savedIdb = globalThis.indexedDB;
  delete globalThis.indexedDB;
  assert.equal(await settings.grantDir("image"), false);
  assert.equal(await settings.openDirWrite("image", "a.webp"), null);
  assert.equal(await settings.saveDirBlob("image", "a.webp", new Blob(["x"])), false);
  globalThis.indexedDB = savedIdb;
});
