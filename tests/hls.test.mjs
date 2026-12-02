import { test } from "node:test";
import assert from "node:assert/strict";
import { parsePlaylist } from "../src/kernel/hls.js";
import { createDownloader } from "../src/kernel/download.js";

const BASE = "https://142.248.97.73:11306/data7/jvods/1920/index.m3u8?appId=dsdy&sign=a&timestamp=1";
const PLAYLIST = "https://cdn.example/hls/index.m3u8?sign=a&timestamp=1";

function stubDom() {
  const clicked = [];
  globalThis.document = {
    createElement: (tag) => ({
      tag,
      href: "",
      download: "",
      click() {
        clicked.push({ tag, href: this.href, download: this.download });
      },
      remove() {},
    }),
    body: { appendChild() {} },
  };
  const realSetTimeout = globalThis.setTimeout;
  globalThis.setTimeout = () => ({ unref() {} });
  return {
    clicked,
    restore: () => {
      globalThis.setTimeout = realSetTimeout;
      delete globalThis.document;
    },
  };
}

function fakePicker(state) {
  const prev = globalThis.showSaveFilePicker;
  globalThis.showSaveFilePicker = async ({ suggestedName } = {}) => {
    state.suggestedName = suggestedName;
    return {
      createWritable: async () => ({
        async write(chunk) {
          state.writes.push(new Uint8Array(chunk));
        },
        async close() {
          state.closed = true;
        },
        async abort() {
          state.aborted = true;
        },
      }),
    };
  };
  return () => {
    if (prev === undefined) delete globalThis.showSaveFilePicker;
    else globalThis.showSaveFilePicker = prev;
  };
}

function playlistText(count) {
  const lines = ["#EXTM3U", "#EXT-X-VERSION:3", "#EXT-X-TARGETDURATION:3", "#EXT-X-MEDIA-SEQUENCE:0"];
  for (let i = 0; i < count; i++) lines.push("#EXTINF:3.0,", "seg-" + i + ".ts");
  lines.push("#EXT-X-ENDLIST");
  return lines.join("\n");
}

function playlistResp(text) {
  return { ok: true, status: 200, headers: new Headers(), text: async () => text };
}

// 分片必须是 TS：首字节 0x47，长度至少 188；第 2 字节放序号方便断言写入顺序
function segmentResp(marker) {
  const bytes = new Uint8Array(188);
  bytes[0] = 0x47;
  bytes[1] = marker;
  return {
    ok: true,
    status: 200,
    headers: new Headers(),
    arrayBuffer: async () => bytes.buffer,
  };
}

function segIndex(url) {
  const m = String(url).match(/seg-(\d+)\.ts$/);
  return m ? Number(m[1]) : -1;
}

// —— 清单解析 ——

test("清单：相对分片地址按清单地址解析，注释与 DISCONTINUITY 跳过", () => {
  const text = [
    "#EXTM3U",
    "#EXT-X-VERSION:3",
    "#EXT-X-DISCONTINUITY",
    "#EXTINF:3.0,",
    "seg-0.ts",
    "#EXTINF:3.0,",
    "https://cdn.example/seg-1.ts",
    "#EXT-X-DISCONTINUITY",
    "#EXTINF:2.5,",
    "../1921/seg-2.ts",
  ].join("\n");
  assert.deepEqual(parsePlaylist(text, BASE), [
    "https://142.248.97.73:11306/data7/jvods/1920/seg-0.ts",
    "https://cdn.example/seg-1.ts",
    "https://142.248.97.73:11306/data7/jvods/1921/seg-2.ts",
  ]);
});

test("清单：EXT-X-KEY 为 METHOD=NONE 时照常解析", () => {
  const text = "#EXTM3U\n#EXT-X-KEY:METHOD=NONE\n#EXTINF:1,\na.ts\n";
  assert.deepEqual(parsePlaylist(text, BASE), ["https://142.248.97.73:11306/data7/jvods/1920/a.ts"]);
});

test("清单：加密/多码率/fMP4/字节区间/空清单都报明确错误", () => {
  const cases = [
    ['#EXTM3U\n#EXT-X-KEY:METHOD=AES-128,URI="k"\n#EXTINF:1,\na.ts', /加密/],
    ["#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=800000\nhigh.m3u8", /多码率/],
    ['#EXTM3U\n#EXT-X-MAP:URI="init.mp4"\n#EXTINF:1,\na.m4s', /fMP4/],
    ["#EXTM3U\n#EXTINF:1,\n#EXT-X-BYTERANGE:1000@0\na.ts", /字节区间/],
    ["#EXTM3U\n#EXT-X-ENDLIST", /没有视频分片/],
    ["", /没有视频分片/],
  ];
  for (const [text, re] of cases) {
    assert.throws(() => parsePlaylist(text, BASE), re, text);
  }
});

// —— HLS 下载 ——

test("HLS：分片并发拉取、按序写入、进度与完成提示", async () => {
  const dom = stubDom();
  const toasts = [];
  const state = { writes: [], closed: false, aborted: false };
  const restore = fakePicker(state);
  const nativeFetch = async (url) => {
    if (url === PLAYLIST) return playlistResp(playlistText(3));
    const i = segIndex(url);
    // 第 0 段故意慢：后到的段不许抢在前面写
    if (i === 0) for (let k = 0; k < 40; k++) await Promise.resolve();
    return segmentResp(i);
  };
  try {
    const download = createDownloader({ nativeFetch, toast: (m) => toasts.push(m) });
    const ok = await download(
      { merge: "hls", playlist: PLAYLIST, credentials: "omit", filename: "终局_1080p.ts" },
      { streamToDisk: true, suggestedName: "终局_1080p.ts" }
    );
    assert.equal(ok, true);
    assert.deepEqual(
      state.writes.map((b) => b[1]),
      [0, 1, 2],
      "按分片序号写入"
    );
    assert.ok(state.writes.every((b) => b[0] === 0x47 && b.length === 188));
    assert.equal(state.closed, true);
    assert.equal(state.aborted, false);
    assert.equal(state.suggestedName, "终局_1080p.ts");
    assert.deepEqual(
      toasts.filter((m) => m.startsWith("下载中")),
      ["下载中 1/3", "下载中 2/3", "下载中 3/3"]
    );
    assert.equal(toasts.at(-1), "✓ 下载完成");
    assert.equal(dom.clicked.length, 0, "落盘不走 blob");
  } finally {
    restore();
    dom.restore();
  }
});

test("HLS：分片并发不超过 4", async () => {
  const dom = stubDom();
  const toasts = [];
  const prevCreate = URL.createObjectURL;
  const prevRevoke = URL.revokeObjectURL;
  URL.createObjectURL = () => "blob:hls";
  URL.revokeObjectURL = () => {};
  const text = playlistText(10);
  let inflight = 0;
  let peak = 0;
  const nativeFetch = async (url) => {
    if (url === PLAYLIST) return playlistResp(text);
    inflight++;
    peak = Math.max(peak, inflight);
    for (let k = 0; k < 3; k++) await Promise.resolve();
    inflight--;
    return segmentResp(1);
  };
  try {
    const download = createDownloader({ nativeFetch, toast: (m) => toasts.push(m) });
    const ok = await download({ merge: "hls", playlist: PLAYLIST, filename: "x.ts" });
    assert.equal(ok, true);
    assert.equal(peak, 4, "并发数固定 4");
    assert.equal(dom.clicked.length, 1);
    assert.equal(dom.clicked[0].download, "x.ts");
    assert.equal(toasts.at(-1), "✓ 下载完成");
  } finally {
    URL.createObjectURL = prevCreate;
    URL.revokeObjectURL = prevRevoke;
    dom.restore();
  }
});

test("HLS：清单 403 提示地址已过期，不拉分片并中止半成品", async () => {
  const dom = stubDom();
  const toasts = [];
  const state = { writes: [], closed: false, aborted: false };
  const restore = fakePicker(state);
  let segFetches = 0;
  const nativeFetch = async (url) => {
    if (url === PLAYLIST) return { ok: false, status: 403, headers: new Headers() };
    segFetches++;
    return segmentResp(1);
  };
  try {
    const download = createDownloader({ nativeFetch, toast: (m) => toasts.push(m) });
    const ok = await download(
      { merge: "hls", playlist: PLAYLIST, filename: "x.ts" },
      { streamToDisk: true, suggestedName: "x.ts" }
    );
    assert.equal(ok, false);
    assert.equal(segFetches, 0);
    assert.equal(state.aborted, true);
    assert.equal(state.closed, false);
    assert.equal(toasts.at(-1), "✗ 下载失败：视频地址已过期，请刷新页面");
    assert.ok(!toasts.includes("✓ 下载完成"));
  } finally {
    restore();
    dom.restore();
  }
});

test("HLS：分片失败中止输出并报出序号", async () => {
  const dom = stubDom();
  const toasts = [];
  const state = { writes: [], closed: false, aborted: false };
  const restore = fakePicker(state);
  const nativeFetch = async (url) => {
    if (url === PLAYLIST) return playlistResp(playlistText(3));
    if (segIndex(url) === 1) return { ok: false, status: 500, headers: new Headers() };
    return segmentResp(segIndex(url));
  };
  try {
    const download = createDownloader({ nativeFetch, toast: (m) => toasts.push(m) });
    const ok = await download(
      { merge: "hls", playlist: PLAYLIST, filename: "x.ts" },
      { streamToDisk: true, suggestedName: "x.ts" }
    );
    assert.equal(ok, false);
    assert.equal(state.aborted, true);
    assert.equal(state.closed, false);
    assert.equal(toasts.at(-1), "✗ 下载失败：分片 2/3 返回 HTTP 500");
  } finally {
    restore();
    dom.restore();
  }
});

test("清单：给了媒体源时同源分片换源，跨源绝对地址保持原样", () => {
  const text = [
    "#EXTM3U",
    "#EXTINF:3.0,",
    "seg-0.ts?sign=a",
    "#EXTINF:3.0,",
    "https://other.example/seg-1.ts",
  ].join("\n");
  assert.deepEqual(parsePlaylist(text, PLAYLIST, "https://media.example:11306"), [
    "https://media.example:11306/hls/seg-0.ts?sign=a",
    "https://other.example/seg-1.ts",
  ]);
});

test("HLS：分片地址按播放器实际媒体源改写", async () => {
  const dom = stubDom();
  const toasts = [];
  const state = { writes: [], closed: false, aborted: false };
  const restore = fakePicker(state);
  const segUrls = [];
  const nativeFetch = async (url) => {
    if (url === PLAYLIST) return playlistResp(playlistText(2));
    segUrls.push(url);
    return segmentResp(segIndex(url));
  };
  try {
    const download = createDownloader({ nativeFetch, toast: (m) => toasts.push(m) });
    const ok = await download(
      { merge: "hls", playlist: PLAYLIST, segmentOrigin: "https://media.example:11306", filename: "x.ts" },
      { streamToDisk: true, suggestedName: "x.ts" }
    );
    assert.equal(ok, true);
    assert.deepEqual(segUrls, [
      "https://media.example:11306/hls/seg-0.ts",
      "https://media.example:11306/hls/seg-1.ts",
    ]);
    assert.equal(toasts.at(-1), "✓ 下载完成");
  } finally {
    restore();
    dom.restore();
  }
});

test("HLS：分片被防盗链换成 200 + \"OK\" 时判失败并中止", async () => {
  const dom = stubDom();
  const toasts = [];
  const state = { writes: [], closed: false, aborted: false };
  const restore = fakePicker(state);
  const okBody = new TextEncoder().encode("OK\n");
  const nativeFetch = async (url) => {
    if (url === PLAYLIST) return playlistResp(playlistText(2));
    return {
      ok: true,
      status: 200,
      headers: new Headers({ "content-type": "video/mp2t" }),
      arrayBuffer: async () => okBody.buffer,
    };
  };
  try {
    const download = createDownloader({ nativeFetch, toast: (m) => toasts.push(m) });
    const ok = await download(
      { merge: "hls", playlist: PLAYLIST, filename: "x.ts" },
      { streamToDisk: true, suggestedName: "x.ts" }
    );
    assert.equal(ok, false);
    assert.equal(state.aborted, true);
    assert.match(toasts.at(-1), /不是视频数据/);
    assert.notEqual(toasts.at(-1), "✓ 下载完成");
  } finally {
    restore();
    dom.restore();
  }
});

test("HLS：不支持保存对话框时落成 .ts blob", async () => {
  const dom = stubDom();
  const toasts = [];
  const prevPicker = globalThis.showSaveFilePicker;
  const prevCreate = URL.createObjectURL;
  const prevRevoke = URL.revokeObjectURL;
  delete globalThis.showSaveFilePicker;
  URL.createObjectURL = () => "blob:hls";
  URL.revokeObjectURL = () => {};
  const nativeFetch = async (url) => (url === PLAYLIST ? playlistResp(playlistText(2)) : segmentResp(segIndex(url)));
  try {
    const download = createDownloader({ nativeFetch, toast: (m) => toasts.push(m) });
    const ok = await download({ merge: "hls", playlist: PLAYLIST, filename: "终局_1080p.ts" });
    assert.equal(ok, true);
    assert.equal(dom.clicked.length, 1);
    assert.equal(dom.clicked[0].download, "终局_1080p.ts");
    assert.equal(dom.clicked[0].href, "blob:hls");
    assert.equal(toasts.at(-1), "✓ 下载完成");
  } finally {
    if (prevPicker !== undefined) globalThis.showSaveFilePicker = prevPicker;
    URL.createObjectURL = prevCreate;
    URL.revokeObjectURL = prevRevoke;
    dom.restore();
  }
});
