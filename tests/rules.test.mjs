import { test } from "node:test";
import assert from "node:assert/strict";
import { readFiberAwemeId, readCreatorMusic } from "../src/platforms/douyin/rules.js";
import { douyinAdapter } from "../src/platforms/douyin/adapter.js";

const allAnchors = () =>
  douyinAdapter.downloadPoints.flatMap((point) => point.dom.anchors.map((anchor) => ({ ...anchor, point })));

function elWithFiber(chain) {
  const a = { querySelector: () => null };
  a["__reactFiber$abc123"] = chain;
  return { querySelector: (sel) => (sel === "a" ? a : null), a };
}

test("readFiberAwemeId 从祖先 fiber 的 memoizedProps 取 awemeId", () => {
  const el = elWithFiber({
    memoizedProps: {},
    return: { memoizedProps: { awemeInfo: { awemeId: "7701655982320979215" } }, return: null },
  });
  assert.equal(readFiberAwemeId(el), "7701655982320979215");
});

test("readFiberAwemeId 无 fiber 返回 null", () => {
  const el = { querySelector: () => null };
  assert.equal(readFiberAwemeId(el), null);
});

test("readFiberAwemeId 链路里没有 awemeInfo 返回 null", () => {
  const el = elWithFiber({ memoizedProps: {}, return: { memoizedProps: {}, return: null } });
  assert.equal(readFiberAwemeId(el), null);
});

test("作者作品列表锚点使用函数式 idFrom", () => {
  const rule = allAnchors().find((r) => r.selector === '[data-e2e="author-card-list"] li');
  assert.ok(rule, "缺少 author-card-list 规则");
  assert.equal(typeof rule.idFrom, "function");
  assert.deepEqual(rule.mount, ["self"]);
});

test("详情弹层规则优先挂到播放器盒子，self 排最后", () => {
  const rule = allAnchors().find((r) => r.selector === '[class*="video_"]');
  assert.ok(rule, "缺少 video_ 详情规则");
  assert.ok(
    rule.mount.indexOf(".basePlayerContainer") < rule.mount.indexOf("self"),
    "播放器容器必须排在 self 之前，否则右侧面板展开后按钮不跟随"
  );
});

const MUSIC_PROPS = {
  id: "7714629413057628982",
  title: "@龙小旭创作的原声",
  author: "龙小旭",
  play_url: "https://sf11-cdn-tos.douyinstatic.com/obj/ies-music/7714629474989509439.mp3",
  isSelected: false,
};

function musicCard(props, active = true) {
  const cover = { querySelector: () => null };
  cover["__reactFiber$m1"] = { memoizedProps: {}, return: { memoizedProps: props, return: null } };
  return {
    querySelector: (sel) =>
      sel === '[class*="cover-container-"]'
        ? cover
        : sel === '[class*="playing-border"][class*="active-"]' && active
          ? { className: "playing-border-Q4OOVY active-VjN2WT" }
          : null,
  };
}

test("readCreatorMusic 从配乐卡片组件 props 取原声地址", () => {
  const music = readCreatorMusic(musicCard({ ...MUSIC_PROPS, isSelected: true }));
  assert.equal(music.id, "7714629413057628982");
  assert.equal(music.title, "@龙小旭创作的原声");
  assert.equal(music.author, "龙小旭");
  assert.equal(music.url, MUSIC_PROPS.play_url);
  assert.equal(music.selected, true);
});

test("readCreatorMusic 链路里没有 play_url 返回 null", () => {
  assert.equal(readCreatorMusic({ querySelector: () => null }), null);
});

test("配乐锚点只覆盖 creator 发布页，且只命中试听中的那一行", () => {
  const point = douyinAdapter.downloadPoints.find((p) => p.id === "audio-creator");
  const rule = point && point.dom.anchors.find((r) => r.music);
  assert.ok(rule, "缺少配乐锚点");
  assert.ok(point.page.path.test("/creator-micro/content/post/image"), "发布页必须命中");
  assert.ok(!point.page.path.test("/user/abc"), "普通抖音页不能命中");
  assert.deepEqual(rule.mount, ['[class*="cover-container-"]']);
  // isSelected 标记优先：没有 active 边框也认
  assert.equal(rule.idFrom(musicCard({ ...MUSIC_PROPS, isSelected: true }, false)), "7714629413057628982");
  // 只有 active 边框（props 里没标记）也认
  assert.equal(rule.idFrom(musicCard(MUSIC_PROPS, true)), "7714629413057628982");
  // 未试听的行两个标记都没有，不挂按钮
  assert.equal(rule.idFrom(musicCard(MUSIC_PROPS, false)), null);
});

test("详情大按钮只在详情播放出现，且让开底部控制条与右侧图标列", () => {
  const anchors = allAnchors().filter((r) => r.kind === "detail");
  assert.ok(anchors.length >= 2, "详情锚点缺失");
  for (const rule of anchors) {
    assert.equal(typeof rule.gate, "function", "缺少 gate");
    // 右侧 45px 图标列（听抖音/更多…）在 1857~1902，按钮右边缘退到 1848 才不压它
    assert.deepEqual(rule.pos, { right: 72, bottom: 64 });
    // 信息流卡片：不在弹层里，路径也不是详情页 → 不挂大按钮
    assert.equal(rule.gate({ closest: () => null }), false);
    // 详情弹层里的播放器 → 挂
    assert.equal(
      rule.gate({ closest: (sel) => (/modal-video-container/.test(sel) ? {} : null) }),
      true
    );
  }
});

test("图文锚点与视频卡片同一套挂载链，只认 /note/ 链接", () => {
  const point = douyinAdapter.downloadPoints.find((p) => p.id === "image-card");
  const rule = point && point.dom.anchors.find((r) => r.note);
  assert.ok(rule, "缺少图文锚点");
  assert.ok(point.page.path.test("/user/self"), "主页收藏列表必须命中");
  assert.deepEqual(rule.mount, [".videoImage", "self", 'a[href*="/note/"]']);
  assert.equal(rule.idFrom.type, "innerHref");
  assert.deepEqual("/note/7719728782677180395?count=10".match(rule.idFrom.pattern).slice(1), [
    "7719728782677180395",
  ]);
});
