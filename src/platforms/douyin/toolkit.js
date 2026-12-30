// 抖音站点适配工具集：站点级能力封装，供该站点的多个下载点复用。
import {
  readAwemeInfo,
  readCreatorMusic,
  readNoteImages,
} from "./rules.js";
import { normalizeQuality, sortStreams, sanitizeName } from "../../standard/extract.js";
import { singlePlan, seriesPlan } from "../../standard/plan.js";
import { currentUrl } from "../../standard/url.js";

export function douyinGetUserInfo(input) {
  if (!input) return { id: "", name: "" };
  if (typeof input.querySelector === "function") {
    const ai = readAwemeInfo(input);
    const a = ai && ai.authorInfo;
    return {
      id: String((a && (a.uid || a.secUid || a.sec_uid)) || ""),
      name: String((a && a.nickname) || ""),
    };
  }
  const a = input.authorInfo || input.author;
  if (a && typeof a === "object") {
    return {
      id: String(a.uid || a.secUid || a.sec_uid || ""),
      name: String(a.nickname || ""),
    };
  }
  return { id: String(input.authorId || ""), name: String(input.author || "") };
}

export function douyinNormalizeStreams(raw) {
  const video = raw && raw.video;
  const out = [];
  const seen = new Set();
  for (const br of (video && video.bit_rate) || []) {
    const pa = br.play_addr || {};
    const urls = pa.url_list || [];
    if (!urls.length) continue;
    const label = normalizeQuality(br.gear_name, {});
    if (!label) continue;
    if (seen.has(label)) continue;
    seen.add(label);
    out.push({ label, url: urls[0] });
  }
  if (!out.length) {
    const pa = (video && video.play_addr) || {};
    const ul = pa.url_list || [];
    if (ul.length) out.push({ label: "默认", url: ul[0] });
  }
  return sortStreams(out);
}

export function douyinParse(raw) {
  if (!raw || !raw.aweme_id) return null;
  const streams = douyinNormalizeStreams(raw);
  if (!streams.length) return null;
  const tags = Array.isArray(raw.text_extra)
    ? raw.text_extra
        .map((t) => t && (t.hashtag_name || t.hashtagName))
        .filter(Boolean)
        .map((n) => "#" + n)
    : [];
  const created = Number(raw.create_time) > 0 ? new Date(Number(raw.create_time) * 1000).toISOString() : "";
  return {
    videoId: String(raw.aweme_id),
    title: raw.desc || "",
    author: (raw.author && raw.author.nickname) || "",
    desc: raw.desc || "",
    authorId: String((raw.author && (raw.author.uid || raw.author.sec_uid)) || ""),
    publishedAt: created,
    tags,
    streams,
  };
}

function imageExt(url) {
  const m = String(url || "").match(/\.(webp|jpe?g|png|avif)(?:[?#]|$)/i);
  if (!m) return ".jpg";
  const ext = m[1].toLowerCase();
  return ext === "jpeg" ? ".jpg" : "." + ext;
}

const AUDIO_EXT = {
  "audio/mpeg": "mp3",
  "audio/mp3": "mp3",
  "audio/mp4": "m4a",
  "audio/x-m4a": "m4a",
  "audio/aac": "aac",
};

// 一半的配乐地址不带扩展名（/obj/tos-cn-ve-2774/<hash>），实测是 audio/mp4 容器；
// 只靠地址猜会把 m4a 存成 .mp3，只能先探一个字节看 CDN 回的 content-type
export async function douyinMusicExt(url) {
  const m = String(url || "").match(/\.(mp3|m4a|aac)(?:[?#]|$)/i);
  if (m) return m[1].toLowerCase();
  try {
    const resp = await globalThis.fetch(url, { credentials: "omit", headers: { Range: "bytes=0-0" } });
    const ct = String(resp.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
    if (AUDIO_EXT[ct]) return AUDIO_EXT[ct];
  } catch (e) {}
  return "mp3";
}

export async function douyinResolveAudio(item, stream) {
  const ext = await douyinMusicExt(stream.url);
  return singlePlan({
    kind: "audio",
    url: stream.url,
    credentials: "omit",
    filename: sanitizeName((item.author ? item.author + "_" : "") + (item.title || "配乐")) + "." + ext,
  });
}

export function douyinResolveImage(item, stream) {
  const base = sanitizeName((item.author ? item.author + "_" : "") + (item.title || "图文"));
  if (stream.kind === "all") {
    return seriesPlan({
      kind: "image",
      files: item.images.map((url, i) => ({
        url,
        credentials: "omit",
        filename: base + "_" + (i + 1) + imageExt(url),
      })),
    });
  }
  const index = typeof stream.index === "number" ? stream.index : 0;
  return singlePlan({
    kind: "image",
    url: stream.url,
    credentials: "omit",
    filename: base + "_" + (index + 1) + imageExt(stream.url),
  });
}

export function douyinResolveVideo(item, stream) {
  return singlePlan({
    kind: "video",
    url: stream.url,
    credentials: "omit",
    filename: sanitizeName(item.author + "_" + item.title + "_" + stream.label) + ".mp4",
  });
}

// 配乐卡片的档位只有一条（那条 CDN 原声），标题/作者取组件 props
export function douyinMusicItem(videoId, el) {
  const music = readCreatorMusic(el);
  if (!music) return null;
  return {
    videoId,
    title: music.title || "配乐",
    author: music.author,
    streams: [{ label: "原声音频", url: music.url }],
    music: true,
  };
}

// 图文卡片：档位是一组图片地址，「全部」排第一，后面逐张
export function douyinNoteItem(videoId, el) {
  const note = readNoteImages(el);
  if (!note) return null;
  return {
    videoId,
    title: note.title || "图文",
    author: note.author,
    images: note.urls,
    streams: [
      { label: "全部（" + note.urls.length + " 张）", kind: "all", url: "" },
      ...note.urls.map((url, i) => ({ label: "第 " + (i + 1) + " 张", kind: "image", index: i, url })),
    ],
  };
}

// fiber 的 awemeInfo 是页面归一化后的 camelCase 结构，这里折回接口原始形状，
// 让 DOM 数据源与网络数据源共用同一套 parse / 清晰度规则。
export function douyinFiberToRaw(ai) {
  const video = ai.video || {};
  const srcs = (list) => (list || []).map((p) => (p && p.src) || "").filter(Boolean);
  return {
    aweme_id: ai.awemeId,
    desc: ai.itemTitle || ai.desc || "",
    author: { nickname: (ai.authorInfo && ai.authorInfo.nickname) || "" },
    video: {
      bit_rate: (video.bitRateList || []).map((g) => ({
        gear_name: g.gearName,
        play_addr: { url_list: srcs(g.playAddr) },
      })),
      play_addr: { url_list: srcs(video.playAddr) },
    },
  };
}

export function douyinVideoUrl(item) {
  const id = String((item && (item.videoId || item.id)) || "");
  return id ? "https://www.douyin.com/video/" + id : "";
}

export function douyinNoteUrl(item) {
  const id = String((item && (item.videoId || item.id)) || "");
  return id ? "https://www.douyin.com/note/" + id : "";
}

export function douyinCurrentUrl() {
  return currentUrl();
}

export const douyinDomSources = [
  {
    id: "douyin-fiber",
    scan(root) {
      const out = [];
      for (const el of root.querySelectorAll('[data-e2e="author-card-list"] li')) {
        const ai = readAwemeInfo(el);
        if (!ai) continue;
        const item = douyinParse(douyinFiberToRaw(ai));
        if (item) out.push(item);
      }
      return out;
    },
  },
];
