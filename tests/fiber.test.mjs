import { test } from "node:test";
import assert from "node:assert/strict";
import { douyinAdapter } from "../src/platforms/douyin/adapter.js";
import { douyinFiberToRaw as fiberToRaw, douyinMusicExt as musicExt } from "../src/platforms/douyin/toolkit.js";
import { readNoteImages } from "../src/platforms/douyin/rules.js";
import { scanDomSources } from "../src/kernel/hook.js";
import { createStore } from "../src/kernel/store.js";

const ai = {
  awemeId: "7701655982320979215",
  itemTitle: "标题",
  authorInfo: { nickname: "作者" },
  video: {
    bitRateList: [
      { gearName: "1080_1_1", width: 1920, height: 1080, playAddr: [{ src: "https://cdn/1080-h265" }] },
      { gearName: "normal_1080_0", width: 1920, height: 1080, playAddr: [{ src: "https://cdn/1080" }] },
      { gearName: "normal_720_0", width: 1280, height: 720, playAddr: [{ src: "https://cdn/720" }] },
      { gearName: "low_540_0", width: 1024, height: 576, playAddr: [{ src: "https://cdn/540" }] },
    ],
    playAddr: [{ src: "https://cdn/default" }],
  },
};

test("fiberToRaw 折回接口形状后可被 parse 复用", () => {
  const item = douyinAdapter.parse(fiberToRaw(ai));
  assert.equal(item.videoId, "7701655982320979215");
  assert.equal(item.title, "标题");
  assert.equal(item.author, "作者");
  assert.deepEqual(
    item.streams.map((s) => s.label),
    ["1080p", "720p", "540p"]
  );
  assert.equal(item.streams[0].url, "https://cdn/1080-h265");
});

test("fiberToRaw 无 bitRateList 时回落到 playAddr", () => {
  const raw = fiberToRaw({ awemeId: "1", video: { playAddr: [{ src: "https://cdn/only" }] } });
  const item = douyinAdapter.parse(raw);
  assert.deepEqual(item.streams, [{ label: "默认", url: "https://cdn/only" }]);
});

test("scanDomSources 写入仓库，streams 未变时不重复通知", () => {
  const store = createStore();
  let changes = 0;
  store.onChange(() => changes++);
  const adapter = { domSources: [{ id: "x", scan: () => [douyinAdapter.parse(fiberToRaw(ai))] }] };
  scanDomSources(adapter, store);
  assert.equal(store.size, 1);
  assert.equal(changes, 1);
  scanDomSources(adapter, store);
  assert.equal(changes, 1);
});

test("scanDomSources 单个源抛错不影响其他源", () => {
  const store = createStore();
  const adapter = {
    domSources: [
      { id: "bad", scan: () => { throw new Error("boom"); } },
      { id: "good", scan: () => [douyinAdapter.parse(fiberToRaw(ai))] },
    ],
  };
  scanDomSources(adapter, store);
  assert.equal(store.size, 1);
});

test("douyin-fiber 源从列表卡片读数据", () => {
  const a = { querySelector: () => null };
  a["__reactFiber$1"] = { memoizedProps: {}, return: { memoizedProps: { awemeInfo: ai }, return: null } };
  const li = { querySelector: (sel) => (sel === "a" ? a : null) };
  const root = { querySelectorAll: () => [li] };
  const src = douyinAdapter.domSources.find((s) => s.id === "douyin-fiber");
  const items = src.scan(root);
  assert.equal(items.length, 1);
  assert.equal(items[0].videoId, "7701655982320979215");
  assert.equal(items[0].streams.length, 3);
});

const MUSIC_URL = "https://sf11-cdn-tos.douyinstatic.com/obj/ies-music/7714629474989509439.mp3";
const MUSIC_PROPS = {
  id: "7714629413057628982",
  title: "@龙小旭创作的原声",
  author: "龙小旭",
  play_url: MUSIC_URL,
  isSelected: true,
};

function musicCard(props) {
  const cover = { querySelector: () => null };
  cover["__reactFiber$m1"] = { memoizedProps: {}, return: { memoizedProps: props, return: null } };
  return { querySelector: (sel) => (sel === '[class*="cover-container-"]' ? cover : null) };
}

test("配乐 stub 只对配乐锚点生效，档位就是那条 CDN 原声", () => {
  const el = musicCard(MUSIC_PROPS);
  const point = douyinAdapter.downloadPoints.find((p) => p.id === "audio-creator");
  const item = point.stub("7714629413057628982", el, { music: true });
  assert.equal(item.videoId, "7714629413057628982");
  assert.equal(item.author, "龙小旭");
  assert.deepEqual(item.streams, [{ label: "原声音频", url: MUSIC_URL }]);
  // 视频下载点不挂 stub，不会凭空造配乐条目
  assert.equal(douyinAdapter.downloadPoints.find((p) => p.id === "video-card").stub, undefined);
});

test("配乐下载按地址扩展名命名，凭据 omit", async () => {
  const point = douyinAdapter.downloadPoints.find((p) => p.id === "audio-creator");
  const plan = await point.resolve({ music: true, title: "@龙小旭创作的原声", author: "龙小旭" }, { url: MUSIC_URL });
  assert.equal(plan.url, MUSIC_URL);
  assert.equal(plan.credentials, "omit");
  assert.equal(plan.kind, "audio");
  assert.equal(plan.type, "single");
  assert.equal(plan.filename, "龙小旭_@龙小旭创作的原声.mp3");
});

test("无扩展名的配乐地址按 content-type 定成 m4a", async () => {
  const url = "https://sf6-cdn-tos.douyinstatic.com/obj/tos-cn-ve-2774/o8eWaS8DzG5b0mTgUAciZoWfQFkG9TnZDIxBeC";
  const oldFetch = globalThis.fetch;
  globalThis.fetch = async () => ({ headers: { get: () => "audio/mp4" } });
  try {
    assert.equal(await musicExt(url), "m4a");
  } finally {
    globalThis.fetch = oldFetch;
  }
});

test("探测失败时退回 mp3，不阻断下载", async () => {
  const oldFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    throw new Error("network down");
  };
  try {
    assert.equal(await musicExt("https://sf6-cdn-tos.douyinstatic.com/obj/tos-cn-ve-2774/unknown"), "mp3");
  } finally {
    globalThis.fetch = oldFetch;
  }
});

const NOTE_INFO = {
  awemeId: "7719728782677180395",
  desc: "18 夏日。#人造人18号 #龙珠Z",
  awemeType: 68,
  authorInfo: { nickname: "御弟哥哥" },
  images: [
    {
      width: 1440,
      height: 2560,
      uri: "tos-cn-i-0813/i1",
      urlList: [
        "https://p3/i1~tplv-dy-aweme-images:q75.webp?s=1",
        "https://p9/i1~tplv-dy-aweme-images:q75.webp?s=2",
        "https://p3/i1~tplv-dy-aweme-images:q75.jpeg?s=3",
      ],
    },
    {
      width: 1152,
      height: 2048,
      uri: "tos-cn-i-0813/i2",
      urlList: [
        "https://p3/i2~tplv-dy-aweme-images:q75.jpeg?s=4",
        "https://p3/i2~tplv-dy-aweme-images:q75.webp?s=5",
      ],
    },
  ],
};

function noteCard(info) {
  const a = { querySelector: () => null };
  a["__reactFiber$n1"] = { memoizedProps: {}, return: { memoizedProps: { awemeInfo: info }, return: null } };
  return { querySelector: (sel) => (sel === "a" ? a : null) };
}

test("readNoteImages 取每张图的 webp，标题作者来自 props", () => {
  const note = readNoteImages(noteCard(NOTE_INFO));
  assert.equal(note.id, "7719728782677180395");
  assert.equal(note.author, "御弟哥哥");
  assert.equal(note.urls.length, 2);
  assert.match(note.urls[0], /q75\.webp/);
  // 第一条不是 webp 的图也要挑出 webp
  assert.match(note.urls[1], /q75\.webp/);
});

test("图文 stub：「全部」排第一，后面逐张；普通锚点不生效", () => {
  const point = douyinAdapter.downloadPoints.find((p) => p.id === "image-card");
  const item = point.stub("7719728782677180395", noteCard(NOTE_INFO), { note: true });
  assert.equal(item.images.length, 2);
  assert.equal(item.streams[0].label, "全部（2 张）");
  assert.equal(item.streams[0].kind, "all");
  assert.deepEqual(
    item.streams.slice(1).map((s) => s.label),
    ["第 1 张", "第 2 张"]
  );
  assert.equal(douyinAdapter.downloadPoints.find((p) => p.id === "video-card").stub, undefined);
});

test("图文下载：全部走一组文件，单张按序号命名", async () => {
  const point = douyinAdapter.downloadPoints.find((p) => p.id === "image-card");
  const item = point.stub("1", noteCard(NOTE_INFO), { note: true });
  const all = point.resolve(item, item.streams[0]);
  assert.equal(all.type, "series");
  assert.deepEqual(
    all.files.map((f) => f.filename),
    ["御弟哥哥_18 夏日。#人造人18号 #龙珠Z_1.webp", "御弟哥哥_18 夏日。#人造人18号 #龙珠Z_2.webp"]
  );
  assert.equal(all.files[0].credentials, "omit");
  // 下载目录按类别分派：图片计划必须自带 kind，否则会被当成视频写进视频目录
  assert.equal(all.kind, "image");
  const one = point.resolve(item, item.streams[2]);
  assert.equal(one.url, item.images[1]);
  assert.equal(one.kind, "image");
  assert.match(one.filename, /_2\.webp$/);
});
