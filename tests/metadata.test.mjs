import { test } from "node:test";
import assert from "node:assert/strict";

const mem = new Map();
globalThis.localStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => mem.set(k, String(v)),
  removeItem: (k) => mem.delete(k),
};

const settings = await import("../src/kernel/settings.js");
const naming = await import("../src/kernel/naming.js");
const workInfo = await import("../src/kernel/work-info.js");
const meta = await import("../src/kernel/media-meta.js");
const { createDownloader } = await import("../src/kernel/download.js");
const { douyinAdapter } = await import("../src/platforms/douyin/adapter.js");
const { bilibiliAdapter } = await import("../src/platforms/bilibili/adapter.js");
const { xiaohongshuAdapter } = await import("../src/platforms/xiaohongshu/adapter.js");
const { youtubeAdapter } = await import("../src/platforms/youtube/adapter.js");
const { dusheAdapter } = await import("../src/platforms/dushe/adapter.js");

const pointOf = (adapter, type, id) =>
  adapter.downloadPoints.find((p) => p.type === type && (!id || p.id === id));

const enc = new TextEncoder();

function concat(...parts) {
  const total = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(total);
  let pos = 0;
  for (const p of parts) {
    out.set(p, pos);
    pos += p.length;
  }
  return out;
}

function u32be(v) {
  return new Uint8Array([(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255]);
}

function bodyOf(chunks) {
  return new ReadableStream({
    start(c) {
      for (const chunk of chunks) c.enqueue(new Uint8Array(chunk));
      c.close();
    },
  });
}

function box(type, payload) {
  return concat(u32be(8 + payload.length), enc.encode(type), payload);
}

function minimalMp4() {
  return concat(box("ftyp", enc.encode("isom\x00\x00\x02\x00")), box("moov", enc.encode("m")), box("mdat", [1, 2, 3, 4]));
}

function minimalWebp() {
  // RIFF chunk 需按偶数字节对齐：3 字节数据后补 1 字节 pad
  const chunk = concat(enc.encode("VP8 "), new Uint8Array([3, 0, 0, 0]), new Uint8Array([1, 2, 3, 0]));
  return concat(enc.encode("RIFF"), new Uint8Array([4 + chunk.length, 0, 0, 0]), enc.encode("WEBP"), chunk);
}

function minimalJpeg() {
  return concat(
    new Uint8Array([0xff, 0xd8]),
    new Uint8Array([0xff, 0xe0, 0x00, 0x06, 0x4a, 0x46, 0x49, 0x46]),
    new Uint8Array([0xff, 0xda, 0x00, 0x04, 0x00, 0x00]),
    new Uint8Array([0x12, 0x34, 0xff, 0xd9])
  );
}

function stubBlobDom() {
  const blobs = [];
  const clicked = [];
  const realUrl = { create: URL.createObjectURL, revoke: URL.revokeObjectURL };
  URL.createObjectURL = (blob) => {
    blobs.push(blob);
    return "blob:test-" + blobs.length;
  };
  URL.revokeObjectURL = () => {};
  globalThis.document = {
    createElement: () => ({
      href: "",
      download: "",
      click() {
        clicked.push({ href: this.href, download: this.download });
      },
      remove() {},
    }),
    body: { appendChild() {} },
  };
  const realSetTimeout = globalThis.setTimeout;
  globalThis.setTimeout = () => ({ unref() {} });
  return {
    blobs,
    clicked,
    async bytesAt(i) {
      return new Uint8Array(await blobs[i].arrayBuffer());
    },
    restore() {
      URL.createObjectURL = realUrl.create;
      URL.revokeObjectURL = realUrl.revoke;
      globalThis.setTimeout = realSetTimeout;
      delete globalThis.document;
    },
  };
}

function fieldsOf(data) {
  return Object.fromEntries(meta.normalizeFields(data).map((f) => [f.key, f.value]));
}

test("命名设置：按站点与类型独立保存，空值回落默认，兼容旧取值", () => {
  mem.clear();
  assert.equal(settings.namingFormat("douyin", "video"), "VD_{date}_{seq}");
  assert.equal(settings.setNamingFormat("douyin", "video", "{author}_{title}"), "{author}_{title}");
  assert.equal(settings.namingFormat("douyin", "video"), "{author}_{title}");
  assert.equal(settings.namingFormat("douyin", "image"), "VD_{date}_{seq}");
  assert.equal(settings.namingFormat("douyin", "audio"), "VD_{date}_{seq}");
  settings.setNamingFormat("douyin", "audio", "{music}");
  settings.setNamingFormat("bilibili", "video", "BILI_{title}");
  assert.equal(settings.namingFormat("douyin", "audio"), "{music}");
  assert.equal(settings.namingFormat("bilibili", "video"), "BILI_{title}");
  assert.equal(settings.namingFormat("bilibili", "audio"), "VD_{date}_{seq}");
  assert.equal(settings.setNamingFormat("douyin", "video", ""), "VD_{date}_{seq}");
  assert.equal(settings.namingFormat("douyin", "video"), "VD_{date}_{seq}");
  mem.set("dl:naming:douyin:video", "legacy");
  assert.equal(settings.namingFormat("douyin", "video"), "{author}_{title}_{quality}");
  mem.set("dl:naming:douyin:video", "vd");
  assert.equal(settings.namingFormat("douyin", "video"), "VD_{date}_{seq}");
});

test("命名标签：可选通配符按站点与类型区分（由适配器 downloadPoints 声明）", () => {
  const adapters = {
    douyin: douyinAdapter,
    bilibili: bilibiliAdapter,
    xiaohongshu: xiaohongshuAdapter,
    youtube: youtubeAdapter,
    dushe: dusheAdapter,
  };
  const tags = (adapter, kind) =>
    naming.namingTagGroups(adapter.downloadPoints, kind).flatMap((g) => g.items.map((i) => i.tag));
  const typesOf = (adapter) => [...new Set(adapter.downloadPoints.map((p) => p.type))];
  const common = ["date", "seq", "title", "platform", "id", "kind"];
  for (const [site, adapter] of Object.entries(adapters)) {
    for (const kind of typesOf(adapter)) {
      const list = tags(adapter, kind);
      for (const tag of common) assert.ok(list.includes(tag), `${site}/${kind} 应包含 ${tag}`);
      assert.equal(list.includes("quality"), kind === "video", `${site}/${kind} quality`);
      assert.equal(list.includes("music"), site === "douyin" && kind === "audio", `${site}/${kind} music`);
      assert.equal(list.includes("author"), site !== "dushe", `${site}/${kind} author`);
      assert.equal(list.includes("published"), kind === "video" && site !== "dushe", `${site}/${kind} published`);
    }
  }
  assert.deepEqual(typesOf(douyinAdapter).sort(), ["audio", "image", "video"]);
  for (const adapter of [bilibiliAdapter, xiaohongshuAdapter, youtubeAdapter, dusheAdapter]) {
    assert.deepEqual(typesOf(adapter), ["video"]);
  }
  assert.deepEqual(tags(douyinAdapter, "audio").filter((t) => ["quality", "published", "music"].includes(t)), ["music"]);
  assert.ok(!tags(douyinAdapter, "image").includes("music"));
  assert.ok(tags(douyinAdapter, "video").includes("published"));
  assert.ok(!tags(dusheAdapter, "video").includes("author"));
  assert.ok(pointOf(douyinAdapter, "video").sourceUrl({ videoId: "123" }).includes("/video/123"));
  assert.ok(pointOf(douyinAdapter, "image").sourceUrl({ videoId: "123" }).includes("/note/123"));
  // 下载点标准化：类型 / 页面 / DOM / 取链 / 元数据列表
  for (const adapter of Object.values(adapters)) {
    for (const point of adapter.downloadPoints) {
      assert.ok(point.id && point.type && point.label);
      assert.ok(point.page && typeof point.page === "object");
      assert.ok(Array.isArray(point.dom.anchors) && point.dom.anchors.length > 0);
      assert.equal(typeof point.resolve, "function");
      assert.ok(Array.isArray(point.metaTags) && point.metaTags.length > 0);
    }
  }
});

test("VD 命名：日期戳、批次名、扩展名与系列后缀", () => {
  mem.clear();
  settings.setNamingFormat("douyin", "video", "VD_{date}_{seq}");
  assert.equal(naming.dateStamp(new Date(2026, 11, 21)), "20261221");
  assert.equal(naming.batchName("20261221", 7), "VD_20261221_007");
  assert.equal(naming.batchName("20261221", 1234), "VD_20261221_1234");
  assert.equal(naming.extOf("a/b/c.MP4"), ".MP4");
  assert.equal(naming.extOf("noext"), "");
  const meta = { item: { videoId: "1", title: "标题" }, stream: { label: "1080p" }, platform: "douyin" };
  const batch = { date: "20261221", seq: 7, name: "VD_20261221_007" };
  const single = naming.renamePlan({ filename: "作者_标题_1080p.mp4", url: "u" }, batch, "x", meta);
  assert.equal(single.filename, "VD_20261221_007.mp4");
  assert.equal(single.url, "u");
  const series = naming.renamePlan(
    { series: true, files: [{ filename: "a_1.webp", url: "1" }, { filename: "a_2.webp", url: "2" }] },
    batch,
    "x",
    meta
  );
  assert.deepEqual(series.files.map((f) => f.filename), ["VD_20261221_007_01.webp", "VD_20261221_007_02.webp"]);
});

test("命名格式：标签替换、空标签清理、非法字符与未知标签", () => {
  mem.clear();
  settings.setNamingFormat("douyin", "video", "VD_{date}_{seq}");
  const meta = {
    item: {
      videoId: "7600",
      title: "标题/测试",
      author: "作者甲",
      publishedAt: "2026-12-20T10:00:00+08:00",
      music: { title: "配乐名" },
    },
    stream: { label: "1080p" },
    platform: "bilibili",
    platformLabel: "哔哩哔哩",
  };
  const batch = { date: "20261221", seq: 3, name: "VD_20261221_003" };
  assert.equal(
    naming.formatBaseName("{date}_{seq}_{platform}_{author}_{title}_{quality}", meta, batch),
    "20261221_003_哔哩哔哩_作者甲_标题_测试_1080p"
  );
  assert.equal(naming.formatBaseName("{published}_{id}_{music}_{kind}", meta, batch), "20261220_7600_配乐名_视频");
  assert.equal(
    naming.formatBaseName("{author}-{title}", { ...meta, item: { ...meta.item, author: "" } }, batch),
    "标题_测试"
  );
  assert.equal(naming.formatBaseName("{author}__{title}", { ...meta, item: { ...meta.item, author: "" } }, batch), "标题_测试");
  assert.equal(naming.formatBaseName("A{unknown}B", meta, batch), "A{unknown}B");
  assert.equal(naming.formatBaseName("{title}", { item: { title: "a".repeat(200) }, platform: "x" }, batch).length, 120);
  assert.equal(naming.formatBaseName("{author}_{title}", meta, batch), "作者甲_标题_测试");
  const plan = naming.renamePlan({ filename: "a.mp4" }, batch, "a", meta, "{author}_{seq}");
  assert.equal(plan.filename, "作者甲_003.mp4");
});

test("命名格式跨子域共享：同一站点同一类型的格式在子域间互通，不同类型互不影响", () => {
  const jar = new Map();
  const jarAttrs = new Map();
  const cookieDoc = {
    get cookie() {
      return [...jar.entries()].map(([k, v]) => k + "=" + v).join("; ");
    },
    set cookie(raw) {
      const [pair, ...attrs] = String(raw)
        .split(";")
        .map((s) => s.trim());
      const i = pair.indexOf("=");
      if (i < 0) return;
      const name = pair.slice(0, i);
      const value = pair.slice(i + 1);
      const maxAge = attrs.find((a) => /^max-age=/i.test(a));
      if (!value || (maxAge && Number(maxAge.split("=")[1]) <= 0)) {
        jar.delete(name);
        jarAttrs.delete(name);
      } else {
        jar.set(name, value);
        jarAttrs.set(name, attrs.join("; "));
      }
    },
  };
  const realDoc = globalThis.document;
  const realLoc = globalThis.location;
  const realStore = globalThis.localStorage;
  const originStore = () => new Map();
  const storeOf = (m) => ({
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
  });
  try {
    globalThis.document = cookieDoc;
    globalThis.location = { hostname: "www.douyin.com" };
    globalThis.localStorage = storeOf(originStore());
    settings.setNamingFormat("douyin", "video", "{author}_{title}");
    assert.match([...jarAttrs.values()].join(" "), /domain=\.douyin\.com/i, "应写父域 Cookie 供子域读取");

    // 换个子域：localStorage 是另一份空的，Cookie 里的格式仍要读得到
    globalThis.localStorage = storeOf(originStore());
    globalThis.location = { hostname: "creator.douyin.com" };
    assert.equal(settings.namingFormat("douyin", "video"), "{author}_{title}");
    assert.equal(settings.namingFormat("douyin", "audio"), "VD_{date}_{seq}");
    settings.setNamingFormat("douyin", "audio", "{author}_{music}");
    const base = naming.formatBaseName(
      undefined,
      { item: { videoId: "m1", title: "@龙小旭创作的原声", author: "龙小旭", music: true }, stream: { label: "原声音频" }, platform: "douyin" },
      { date: "20261230", seq: 3 }
    );
    assert.equal(base, "龙小旭_@龙小旭创作的原声");
  } finally {
    globalThis.document = realDoc;
    globalThis.location = realLoc;
    globalThis.localStorage = realStore;
  }
});

test("VD 序号：localStorage 递增；目录里有更大序号时取目录最大值 +1", async () => {
  mem.clear();
  const a = await naming.allocateBatch("20261221");
  assert.deepEqual(a, { date: "20261221", seq: 1, name: "VD_20261221_001" });
  const b = await naming.allocateBatch("20261221");
  assert.equal(b.seq, 2);
  const handle = {
    async *values() {
      yield { kind: "file", name: "VD_20261221_005.mp4" };
      yield { kind: "file", name: "VD_20261221_002_01.webp" };
      yield { kind: "directory", name: "VD_20261221_999.mp4" };
      yield { kind: "file", name: "other.mp4" };
    },
  };
  const c = await naming.allocateBatch("20261221", handle);
  assert.equal(c.seq, 6);
  assert.equal(c.name, "VD_20261221_006");
});

test("字段表：作品信息按标准 fields 输出，空字段跳过、来源地址按平台拼出", () => {
  const payload = workInfo.buildWorkPayload(
    {
      item: { videoId: "7600000000000000001", title: "完整标题", author: "作者甲", desc: "完整文案", tags: ["#a"], music: { title: "配乐", author: "歌手" } },
      stream: { label: "1080p" },
      platform: "douyin",
      platformLabel: douyinAdapter.label,
      downloadPoint: pointOf(douyinAdapter, "video"),
    },
    { name: "VD_20261221_001", date: "20261221", seq: 1 },
    { downloadedAt: "2026-12-21T02:30:00.000Z" }
  );
  assert.equal(payload.producer, "video-downloader");
  assert.equal(payload.schema, "vdl.work/1");
  const f = fieldsOf(payload);
  assert.equal(f.title, "完整标题");
  assert.equal(f.author, "作者甲");
  assert.equal(f.desc, "完整文案");
  assert.deepEqual(f.tags, ["#a"]);
  assert.equal(f.music, "配乐 - 歌手");
  assert.equal(f.sourceUrl, "https://www.douyin.com/video/7600000000000000001");
  assert.equal(f.quality, "1080p");
  assert.equal(f.batch, "VD_20261221_001");
  assert.equal(f.downloadedAt, "2026-12-21T02:30:00.000Z");
  assert.equal(f.platform, "抖音");
  // 标准字段表能被通用清洗
  const normalized = meta.normalizeFields(payload);
  assert.ok(normalized.length > 5);
  assert.ok(normalized.every((x) => x.label && x.group));
});

test("字段表：各平台来源地址与图文序号/分P", () => {
  const bili = fieldsOf(
    workInfo.buildWorkPayload(
      {
        item: { videoId: "cid1", bvid: "BV1xx", page: 2, pageCount: 3, part: "英", title: "t" },
        stream: { label: "高清 1080P" },
        platform: "bilibili",
        platformLabel: bilibiliAdapter.label,
        downloadPoint: pointOf(bilibiliAdapter, "video"),
      },
      { name: "VD_20261221_002" }
    )
  );
  assert.equal(bili.sourceUrl, "https://www.bilibili.com/video/BV1xx?p=2");
  assert.equal(bili.part, "P2 英 / 3");
  const xhs = fieldsOf(
    workInfo.buildWorkPayload(
      {
        item: { videoId: "note123", title: "t" },
        stream: { label: "720p" },
        platform: "xiaohongshu",
        platformLabel: xiaohongshuAdapter.label,
        downloadPoint: pointOf(xiaohongshuAdapter, "video"),
      },
      { name: "b" }
    )
  );
  assert.equal(xhs.sourceUrl, "https://www.xiaohongshu.com/explore/note123");
  const yt = fieldsOf(
    workInfo.buildWorkPayload(
      {
        item: { videoId: "abc", title: "t" },
        stream: { label: "1080p" },
        platform: "youtube",
        platformLabel: youtubeAdapter.label,
        downloadPoint: pointOf(youtubeAdapter, "video"),
      },
      { name: "b" }
    )
  );
  assert.equal(yt.sourceUrl, "https://www.youtube.com/watch?v=abc");
  const series = fieldsOf(
    workInfo.buildWorkPayload(
      {
        item: { videoId: "n1", title: "t", images: ["u1", "u2"] },
        stream: { kind: "all", label: "全部（2 张）" },
        platform: "douyin",
        platformLabel: douyinAdapter.label,
        downloadPoint: pointOf(douyinAdapter, "image"),
      },
      { name: "b" },
      { index: 2, total: 2 }
    )
  );
  assert.equal(series.sourceUrl, "https://www.douyin.com/note/n1");
  assert.equal(series.index, "2 / 2");
  assert.equal(series.kind, "图片");
});

test("下载：VD 命名 + MP4 尾部内嵌字段表，文件名批次与元数据一致", async () => {
  mem.clear();
  settings.setNamingFormat("douyin", "video", "VD_{date}_{seq}");
  const dom = stubBlobDom();
  const toasts = [];
  const mp4 = minimalMp4();
  const nativeFetch = async () => ({
    ok: true,
    status: 200,
    headers: new Headers({ "content-length": String(mp4.length), "content-type": "video/mp4" }),
    body: bodyOf([mp4]),
  });
  try {
    const download = createDownloader({ nativeFetch, toast: (m) => toasts.push(m) });
    const ok = await download(
      { url: "https://cdn/v.mp4", filename: "作者_标题_1080p.mp4" },
      {
        suggestedName: "作者_标题_1080p.mp4",
        meta: {
          item: { videoId: "7600000000000000001", title: "标题", author: "作者甲" },
          stream: { label: "1080p" },
          platform: "douyin",
          platformLabel: douyinAdapter.label,
          downloadPoint: pointOf(douyinAdapter, "video"),
        },
      }
    );
    assert.equal(ok, true);
    assert.equal(dom.clicked.length, 1);
    const name = dom.clicked[0].download;
    assert.match(name, /^VD_\d{8}_\d{3}\.mp4$/);
    const bytes = await dom.bytesAt(0);
    assert.deepEqual(bytes.subarray(0, mp4.length), mp4, "原视频字节不变");
    const hit = meta.readMeta(bytes);
    assert.ok(hit, "应读出 VDLM 字段表");
    const f = fieldsOf(hit.data);
    assert.equal(f.title, "标题");
    assert.equal(f.author, "作者甲");
    assert.equal(f.quality, "1080p");
    assert.equal(f.batch, name.replace(/\.mp4$/, ""));
    assert.equal(f.sourceUrl, "https://www.douyin.com/video/7600000000000000001");
  } finally {
    dom.restore();
  }
});

test("下载：自定义命名格式仍写元数据", async () => {
  mem.clear();
  settings.setNamingFormat("youtube", "video", "{author}_{title}_{quality}");
  const dom = stubBlobDom();
  const mp4 = minimalMp4();
  const nativeFetch = async () => ({
    ok: true,
    status: 200,
    headers: new Headers({ "content-length": String(mp4.length), "content-type": "video/mp4" }),
    body: bodyOf([mp4]),
  });
  try {
    const download = createDownloader({ nativeFetch, toast: () => {} });
    const ok = await download(
      { url: "https://cdn/v.mp4", filename: "作者_标题_1080p.mp4" },
      {
        meta: {
          item: { videoId: "1", title: "标题", author: "作者" },
          stream: { label: "1080p" },
          platform: "youtube",
          platformLabel: youtubeAdapter.label,
          downloadPoint: pointOf(youtubeAdapter, "video"),
        },
      }
    );
    assert.equal(ok, true);
    assert.equal(dom.clicked[0].download, "作者_标题_1080p.mp4");
    const hit = meta.readMeta(await dom.bytesAt(0));
    assert.equal(fieldsOf(hit.data).sourceUrl, "https://www.youtube.com/watch?v=1");
  } finally {
    dom.restore();
    settings.setNamingFormat("youtube", "video", "");
  }
});

test("下载：图文系列按 VD_日期_序号_01 命名，每张都写序号与总数", async () => {
  mem.clear();
  settings.setNamingFormat("douyin", "image", "VD_{date}_{seq}");
  const dom = stubBlobDom();
  const webp = minimalWebp();
  const nativeFetch = async () => ({ ok: true, status: 200, headers: new Headers(), blob: async () => new Blob([webp]) });
  try {
    const download = createDownloader({ nativeFetch, toast: () => {} });
    const ok = await download(
      {
        series: true,
        fileKind: "image",
        files: [
          { url: "https://cdn/1.webp", filename: "作者_描述_1.webp", credentials: "omit" },
          { url: "https://cdn/2.webp", filename: "作者_描述_2.webp", credentials: "omit" },
        ],
      },
      { meta: { item: { videoId: "n1", title: "图文", author: "作者", images: ["u1", "u2"] }, stream: { kind: "all", label: "全部（2 张）" }, platform: "douyin" } }
    );
    assert.equal(ok, true);
    assert.equal(dom.clicked.length, 2);
    assert.match(dom.clicked[0].download, /^VD_\d{8}_\d{3}_01\.webp$/);
    assert.match(dom.clicked[1].download, /^VD_\d{8}_\d{3}_02\.webp$/);
    const batch = dom.clicked[0].download.replace(/_01\.webp$/, "");
    assert.equal(dom.clicked[1].download.replace(/_02\.webp$/, ""), batch);
    for (let i = 0; i < 2; i++) {
      const hit = meta.readMeta(await dom.bytesAt(i));
      const f = fieldsOf(hit.data);
      assert.equal(f.index, `${i + 1} / 2`);
      assert.equal(f.batch, batch);
      assert.equal(f.kind, "图片");
    }
  } finally {
    dom.restore();
  }
});

test("下载：单张图片内存重写内嵌，写入失败时回落保存原文件", async () => {
  mem.clear();
  settings.setNamingFormat("douyin", "image", "VD_{date}_{seq}");
  const dom = stubBlobDom();
  const jpeg = minimalJpeg();
  const nativeFetch = async () => ({
    ok: true,
    status: 200,
    headers: new Headers({ "content-length": String(jpeg.length), "content-type": "image/jpeg" }),
    body: bodyOf([jpeg]),
  });
  try {
    const download = createDownloader({ nativeFetch, toast: () => {} });
    const ok = await download(
      { url: "https://cdn/a.jpg", filename: "作者_标题_1.jpg", fileKind: "image" },
      { meta: { item: { videoId: "n1", title: "标题", images: ["u1"] }, stream: { kind: "image", label: "第 1 张" }, platform: "douyin" } }
    );
    assert.equal(ok, true);
    assert.match(dom.clicked[0].download, /^VD_\d{8}_\d{3}\.jpg$/);
    const hit = meta.readMeta(await dom.bytesAt(0));
    assert.equal(fieldsOf(hit.data).title, "标题");
  } finally {
    dom.restore();
  }
});

test("下载：streamToDisk 保存对话框的建议文件名也使用 VD 命名，流式写盘后追加字段表", async () => {
  mem.clear();
  settings.setNamingFormat("douyin", "video", "VD_{date}_{seq}");
  const written = [];
  const pickerCalls = [];
  const prevPicker = globalThis.showSaveFilePicker;
  globalThis.showSaveFilePicker = async (pickerOpts) => {
    pickerCalls.push(pickerOpts);
    return {
      createWritable: async () => ({
        async write(chunk) {
          for (const b of chunk) written.push(b);
        },
        async close() {},
        async abort() {},
      }),
    };
  };
  const mp4 = minimalMp4();
  const nativeFetch = async () => ({
    ok: true,
    status: 200,
    headers: new Headers({ "content-length": String(mp4.length), "content-type": "video/mp4" }),
    body: bodyOf([mp4]),
  });
  try {
    const download = createDownloader({ nativeFetch, toast: () => {} });
    const ok = await download(
      { url: "https://cdn/v.mp4", filename: "作者_标题_1080p.mp4" },
      {
        streamToDisk: true,
        suggestedName: "作者_标题_1080p.mp4",
        meta: { item: { videoId: "1", title: "标题" }, stream: { label: "1080p" }, platform: "douyin" },
      }
    );
    assert.equal(ok, true);
    assert.match(pickerCalls[0].suggestedName, /^VD_\d{8}_\d{3}\.mp4$/);
    const bytes = new Uint8Array(written);
    assert.deepEqual(bytes.subarray(0, mp4.length), mp4);
    const hit = meta.readMeta(bytes);
    assert.equal(fieldsOf(hit.data).batch, pickerCalls[0].suggestedName.replace(/\.mp4$/, ""));
  } finally {
    globalThis.showSaveFilePicker = prevPicker;
  }
});

test("下载：配乐按命名格式生成 VD 文件名", async () => {
  mem.clear();
  settings.setNamingFormat("douyin", "audio", "VD_{date}_{seq}");
  const dom = stubBlobDom();
  const mp3 = new Uint8Array([0x49, 0x44, 0x33, 0x03, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0xff, 0xfb, 0x90, 0x00]);
  const nativeFetch = async () => ({
    ok: true,
    status: 200,
    headers: new Headers({ "content-length": String(mp3.length), "content-type": "audio/mpeg" }),
    body: bodyOf([mp3]),
  });
  try {
    const download = createDownloader({ nativeFetch, toast: () => {} });
    const ok = await download(
      Promise.resolve({ url: "https://cdn/m.mp3", credentials: "omit", fileKind: "audio", filename: "龙小旭_@龙小旭创作的原声.mp3" }),
      {
        suggestedName: "龙小旭_@龙小旭创作的原声.mp3",
        meta: {
          item: { videoId: "m1", title: "@龙小旭创作的原声", author: "龙小旭", music: true, streams: [] },
          stream: { label: "原声音频", url: "https://cdn/m.mp3" },
          platform: "douyin",
        },
      }
    );
    assert.equal(ok, true);
    assert.match(dom.clicked[0].download, /^VD_\d{8}_\d{3}\.mp3$/);
  } finally {
    dom.restore();
  }
});

test("下载：命名格式按站点与类型分别生效", async () => {
  mem.clear();
  settings.setNamingFormat("douyin", "video", "VID_{author}_{title}");
  settings.setNamingFormat("douyin", "image", "IMG_{author}_{title}");
  settings.setNamingFormat("douyin", "audio", "AUD_{music}");
  settings.setNamingFormat("bilibili", "video", "BILI_{title}");
  const dom = stubBlobDom();
  const mp4 = minimalMp4();
  const webp = minimalWebp();
  const mp3 = new Uint8Array([0x49, 0x44, 0x33, 0x03, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0xff, 0xfb, 0x90, 0x00]);
  const resp = (bytes, type) => ({
    ok: true,
    status: 200,
    headers: new Headers({ "content-length": String(bytes.length), "content-type": type }),
    body: bodyOf([bytes]),
    blob: async () => new Blob([bytes], { type }),
  });
  const nativeFetch = async (url) => {
    if (url.endsWith(".mp4")) return resp(mp4, "video/mp4");
    if (url.endsWith(".webp")) return resp(webp, "image/webp");
    return resp(mp3, "audio/mpeg");
  };
  try {
    const download = createDownloader({ nativeFetch, toast: () => {} });
    assert.equal(
      await download(
        { url: "https://cdn/v.mp4", filename: "x.mp4" },
        { meta: { item: { videoId: "v1", title: "标题", author: "作者" }, stream: { label: "1080p" }, platform: "douyin" } }
      ),
      true
    );
    assert.equal(
      await download(
        { url: "https://cdn/i.webp", filename: "x.webp", fileKind: "image" },
        { meta: { item: { videoId: "i1", title: "图文", author: "作者", images: ["u"] }, stream: { label: "第 1 张" }, platform: "douyin" } }
      ),
      true
    );
    assert.equal(
      await download(
        { url: "https://cdn/m.mp3", filename: "x.mp3", fileKind: "audio" },
        { meta: { item: { videoId: "m1", title: "原声", author: "歌手", music: true }, stream: { label: "原声音频" }, platform: "douyin" } }
      ),
      true
    );
    assert.equal(
      await download(
        { url: "https://cdn/b.mp4", filename: "x.mp4" },
        { meta: { item: { videoId: "b1", title: "标题", author: "作者" }, stream: { label: "1080p" }, platform: "bilibili" } }
      ),
      true
    );
    assert.deepEqual(
      dom.clicked.map((x) => x.download),
      ["VID_作者_标题.mp4", "IMG_作者_图文.webp", "AUD_原声.mp3", "BILI_标题.mp4"]
    );
  } finally {
    dom.restore();
  }
});

test("下载：元数据过大导致写入失败时仍保存原文件并提示", async () => {
  mem.clear();
  settings.setNamingFormat("douyin", "image", "VD_{date}_{seq}");
  const dom = stubBlobDom();
  const toasts = [];
  const prevWarn = console.warn;
  console.warn = () => {};
  const jpeg = minimalJpeg();
  const nativeFetch = async () => ({
    ok: true,
    status: 200,
    headers: new Headers({ "content-length": String(jpeg.length), "content-type": "image/jpeg" }),
    body: bodyOf([jpeg]),
  });
  try {
    const download = createDownloader({ nativeFetch, toast: (m) => toasts.push(m) });
    const ok = await download(
      { url: "https://cdn/a.jpg", filename: "a.jpg", fileKind: "image" },
      { meta: { item: { videoId: "1", title: "t", desc: "x".repeat(66000), images: ["u"] }, stream: { label: "第 1 张" }, platform: "douyin" } }
    );
    assert.equal(ok, true);
    assert.match(dom.clicked[0].download, /^VD_\d{8}_\d{3}\.jpg$/);
    const bytes = await dom.bytesAt(0);
    assert.deepEqual(bytes, jpeg, "写入失败时原文件原样保存");
    assert.ok(toasts.some((t) => t.includes("元数据写入失败")));
  } finally {
    console.warn = prevWarn;
    dom.restore();
  }
});
