import { mergeFmp4Blobs } from "./merge.js";
import { parsePlaylist } from "./hls.js";
import { normalizeDownloadPlan } from "../standard/plan.js";
import { hasDir, grantDir, openDirWrite, saveDirBlob, namingFormat } from "./settings.js";
import { dateStamp, allocateBatch, extOf, formatBaseName, renamePlan } from "./naming.js";
import { buildWorkPayload, workKind } from "./work-info.js";
import { writeMeta, trailingMeta, detectFormat } from "./media-meta.js";

// 内存回退上限：没有 OPFS 或没有保存对话框时，合并只能整份驻留内存
const MERGE_MEMORY_LIMIT = 512 * 1024 * 1024;

// plan 允许是 Promise：长视频平台的清晰度直链要现取（签名会过期），
// 先拿到 Promise 再进下载函数，picker 才能在用户点击的同一次激活里同步弹出。
export function createDownloader({ nativeFetch, toast, opfs }) {
  function tempRoot() {
    if (opfs !== undefined) return Promise.resolve(opfs);
    const nav = globalThis.navigator;
    if (!nav || !nav.storage || typeof nav.storage.getDirectory !== "function") {
      return Promise.resolve(null);
    }
    return nav.storage.getDirectory().catch(() => null);
  }

  async function opfsSink(root, name) {
    const handle = await root.getFileHandle(name, { create: true });
    const writer = await handle.createWritable();
    return {
      async write(chunk) {
        await writer.write(chunk);
      },
      async close() {
        await writer.close();
      },
      async abort() {
        try {
          await writer.abort();
        } catch (e) {}
      },
      async file() {
        return handle.getFile();
      },
      async remove() {
        try {
          await root.removeEntry(name);
        } catch (e) {}
      },
    };
  }

  function memorySink(budget, tooLarge = "当前浏览器不支持大文件合并下载") {
    const chunks = [];
    return {
      async write(chunk) {
        budget.bytes += chunk.length;
        if (budget.bytes > MERGE_MEMORY_LIMIT) {
          throw new Error(tooLarge);
        }
        chunks.push(chunk);
      },
      async close() {},
      async abort() {
        chunks.length = 0;
      },
      file() {
        return new Blob(chunks);
      },
      async remove() {},
    };
  }

  function safeTrailing(fmt, payload) {
    if (!payload) return null;
    try {
      return trailingMeta(fmt, payload);
    } catch (e) {
      toast("✗ 元数据写入失败，已保存原文件：" + (e && e.message ? e.message : e));
      console.warn("[dl] 元数据写入失败：", e);
      return null;
    }
  }

  async function embedBlob(blob, payload, filename) {
    if (!payload) return blob;
    try {
      const bytes = new Uint8Array(await blob.arrayBuffer());
      const fmt = detectFormat(bytes);
      if (!fmt) return blob;
      const out = writeMeta(bytes, payload, { format: fmt });
      return new Blob([out], { type: blob.type || "" });
    } catch (e) {
      toast("✗ 元数据写入失败，已保存原文件：" + (e && e.message ? e.message : e));
      console.warn("[dl] 元数据写入失败：", filename, e);
      return blob;
    }
  }

  function payloadFor(opts, extra) {
    if (!opts || !opts.meta || !opts.batch) return null;
    return buildWorkPayload(opts.meta, opts.batch, { downloadedAt: opts.downloadedAt, ...(extra || {}) });
  }

  function appendFormatFor(name) {
    const ext = extOf(name).toLowerCase();
    if (ext === ".mp4" || ext === ".m4a" || ext === ".m4v" || ext === ".mov") return "isobmff";
    if (ext === ".aac") return "aac";
    return "";
  }

  async function fetchToSink(part, sink, label) {
    const resp = await nativeFetch(part.url, {
      credentials: part.credentials || "omit",
      headers: part.headers,
      ...(part.cache ? { cache: part.cache } : {}),
    });
    if (!resp.ok) throw new Error("HTTP " + resp.status);
    const total = parseInt(resp.headers.get("content-length") || "0", 10) || 0;
    const reader = resp.body.getReader();
    let received = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      await sink.write(value);
      received += value.length;
      if (total) toast("下载" + label + " " + Math.round((received / total) * 100) + "%");
    }
    // 代理/边节点可能回 206 + 完整 content-length 却只给几个字节，不能当成功
    if (total && received < total) {
      throw new Error("数据不完整（" + received + "/" + total + " 字节）");
    }
    return received;
  }

  // 配了下载目录就直接写进目录；没配（或权限被拒）退回 <a download> 的默认下载目录
  // dir = { kind, handle }：handle 是点击时刚授权过的那个，直接用，避免再读一次时状态又回 prompt
  async function saveBlob(blob, filename, dir) {
    if (dir && dir.kind && hasDir(dir.kind)) {
      try {
        if (await saveDirBlob(dir.kind, filename, blob, dir.handle)) return;
        toast("✗ 目录未就绪，本次存到浏览器默认下载目录");
      } catch (e) {
        const why = e && e.message ? e.message : e;
        toast("✗ 写入目录失败，改落默认下载目录：" + why);
        console.warn("[dl] 目录写入失败，已回落默认下载目录：", filename, e);
      }
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }

  // 目录写入器：大文件不必整份驻留内存，直接流进目标目录里的文件
  async function dirWritable(kind, name, handle) {
    if (!kind || !name) return null;
    try {
      return await openDirWrite(kind, name, handle);
    } catch (e) {
      toast("✗ 打开目录文件失败，改落默认下载目录：" + (e && e.message ? e.message : e));
      console.warn("[dl] 打开目录文件失败：", name, e);
      return null;
    }
  }

  async function runSingle(plan, writable, opts = {}) {
    const kind = plan.kind || opts.fileKind || "video";
    const payload = payloadFor(opts);
    const appendFmt = payload ? appendFormatFor(plan.filename || opts.suggestedName) : "";
    // 图片/MP3 这类需要整文件重写的格式走内存，不能用目录流式写入
    if (payload && !appendFmt && writable) {
      try {
        await writable.abort();
      } catch (e) {}
      writable = null;
    }
    if (!writable && (!payload || appendFmt)) {
      writable = await dirWritable(opts.dirKind, plan.filename || opts.suggestedName, opts.dirHandle);
    }
    const resp = await nativeFetch(plan.url, {
      credentials: plan.credentials || "omit",
      headers: plan.headers,
      ...(plan.cache ? { cache: plan.cache } : {}),
    });
    if (!resp.ok) {
      if (writable) await writable.abort();
      toast("✗ 下载失败：HTTP " + resp.status);
      return false;
    }
    const total = parseInt(resp.headers.get("content-length") || "0", 10) || 0;
    const reader = resp.body.getReader();
    const chunks = writable ? null : [];
    let received = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (writable) await writable.write(value);
      else chunks.push(value);
      received += value.length;
      if (total) toast("下载中 " + Math.round((received / total) * 100) + "%");
    }
    if (total && received < total) {
      if (writable) await writable.abort();
      toast("✗ 下载失败：数据不完整（" + received + "/" + total + " 字节）");
      return false;
    }
    if (writable) {
      const tail = appendFmt ? safeTrailing(appendFmt, payload) : null;
      if (tail) await writable.write(tail);
      await writable.close();
      toast("✓ 下载完成");
      return true;
    }
    let blob = new Blob(chunks, { type: resp.headers.get("content-type") || "video/mp4" });
    if (payload) {
      if (appendFmt) {
        const tail = safeTrailing(appendFmt, payload);
        if (tail) blob = new Blob([blob, tail], { type: blob.type || "" });
      } else {
        blob = await embedBlob(blob, payload, plan.filename || opts.suggestedName);
      }
    }
    await saveBlob(blob, plan.filename || opts.suggestedName, { kind, handle: opts.dirHandle });
    toast("✓ 下载完成");
    return true;
  }

  async function runMerged(plan, writable, opts = {}) {
    if (!plan.parts || plan.parts.length < 2) throw new Error("合并计划缺少两路直链");
    const kind = plan.kind || opts.fileKind || "video";
    if (!writable) writable = await dirWritable(opts.dirKind, plan.filename || opts.suggestedName, opts.dirHandle);
    const root = await tempRoot();
    const id = "dl-merge-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);
    let videoSink = null;
    let audioSink = null;
    let output = writable;
    let memoryOutput = null;
    try {
      if (root) {
        try {
          videoSink = await opfsSink(root, id + "-v");
          audioSink = await opfsSink(root, id + "-a");
        } catch (e) {
          // 第二个临时文件创建失败时，第一个可能已经开好写入器，先释放再删
          if (videoSink) await videoSink.abort();
          if (audioSink) await audioSink.abort();
          videoSink = null;
          audioSink = null;
          for (const name of [id + "-v", id + "-a"]) {
            try {
              await root.removeEntry(name);
            } catch (e2) {}
          }
        }
      }
      if (!videoSink) {
        // 两路输入共用一个预算：分开各算 512 MiB 会放行合计超限的任务
        const inputBudget = { bytes: 0 };
        videoSink = memorySink(inputBudget);
        audioSink = memorySink(inputBudget);
      }
      if (!output) {
        memoryOutput = memorySink({ bytes: 0 });
        output = memoryOutput;
      }

      await fetchToSink(plan.parts[0], videoSink, "画面");
      await videoSink.close();
      await fetchToSink(plan.parts[1], audioSink, "音轨");
      await audioSink.close();

      const videoFile = await videoSink.file();
      const audioFile = await audioSink.file();
      try {
        await mergeFmp4Blobs(videoFile, audioFile, output, (p) => toast("合并中 " + p + "%"));
      } catch (e) {
        e.mergeFailed = true;
        throw e;
      }
      const payload = payloadFor(opts);
      if (payload) {
        const tail = safeTrailing("isobmff", payload);
        if (tail) await output.write(tail);
      }
      if (writable) {
        await writable.close();
      } else {
        await saveBlob(memoryOutput.file(), plan.filename || opts.suggestedName, { kind, handle: opts.dirHandle });
      }
      toast("✓ 下载完成（已合并）");
      return true;
    } catch (e) {
      try {
        if (writable) await writable.abort();
        else if (memoryOutput) await memoryOutput.abort();
      } catch (e2) {}
      toast((e && e.mergeFailed ? "✗ 合并失败：" : "✗ 下载失败：") + (e && e.message ? e.message : e));
      return false;
    } finally {
      // 下载中途失败时写入器还开着，不 abort 会锁住临时文件、removeEntry 静默失败
      if (videoSink) {
        await videoSink.abort();
        await videoSink.remove();
      }
      if (audioSink) {
        await audioSink.abort();
        await audioSink.remove();
      }
    }
  }

  // HLS：清单在点击时现取（分片地址带签名，会过期），分片并发 4 拉、按序写入。
  // 中途失败要 abort 写入器，否则用户会拿到一个只有前几段的 .ts。
  async function runHls(plan, writable, opts = {}) {
    let memoryOutput = null;
    let sink = writable;
    const kind = plan.kind || opts.fileKind || "video";
    if (!sink) sink = await dirWritable(opts.dirKind, plan.filename || opts.suggestedName, opts.dirHandle);
    const credentials = plan.credentials || "omit";
    const headers = plan.headers;
    try {
      const resp = await nativeFetch(plan.playlist, { credentials, headers });
      if (!resp.ok) {
        throw new Error(resp.status === 403 ? "视频地址已过期，请刷新页面" : "HTTP " + resp.status);
      }
      const segments = parsePlaylist(await resp.text(), plan.playlist, plan.segmentOrigin);
      if (!sink) {
        memoryOutput = memorySink({ bytes: 0 }, "视频过大，当前浏览器不支持整份存内存");
        sink = memoryOutput;
      }
      const total = segments.length;
      const pending = new Array(total).fill(null); // 已拉到、等按序写入的分片
      const waiters = new Array(total).fill(null);
      let written = 0;
      let failure = null;

      function fail(err) {
        failure = err;
        for (let i = 0; i < total; i++) {
          const wake = waiters[i];
          if (!wake) continue;
          waiters[i] = null;
          wake();
        }
      }

      async function downloadParts() {
        let cursor = 0;
        const worker = async () => {
          while (!failure) {
            const index = cursor++;
            if (index >= total) return;
            let part;
            try {
              const r = await nativeFetch(segments[index], { credentials, headers });
              if (!r.ok) throw new Error("分片 " + (index + 1) + "/" + total + " 返回 HTTP " + r.status);
              part = new Uint8Array(await r.arrayBuffer());
              // 防盗链会回 200 + 3 字节 "OK"，头部还伪装成 video/mp2t，只能看首字节
              if (part.length < 188 || part[0] !== 0x47) {
                throw new Error("分片 " + (index + 1) + "/" + total + " 不是视频数据（可能被防盗链拦截）");
              }
            } catch (e) {
              fail(e);
              return;
            }
            pending[index] = part;
            const wake = waiters[index];
            if (wake) {
              waiters[index] = null;
              wake();
            }
          }
        };
        const workers = [];
        for (let i = 0; i < Math.min(4, total); i++) workers.push(worker());
        await Promise.all(workers);
        if (failure) throw failure;
      }

      async function writeParts() {
        while (written < total) {
          if (failure) throw failure;
          if (!pending[written]) {
            await new Promise((resolve) => {
              waiters[written] = resolve;
              // 注册等待后再确认一次：失败清理可能发生在赋值与等待之间
              if (failure || pending[written]) {
                waiters[written] = null;
                resolve();
              }
            });
            continue;
          }
          await sink.write(pending[written]);
          pending[written] = null;
          written++;
          toast("下载中 " + written + "/" + total);
        }
      }

      await Promise.all([downloadParts(), writeParts()]);
      const payload = payloadFor(opts);
      if (payload) {
        const tail = safeTrailing("ts", payload);
        if (tail) await sink.write(tail);
      }
      if (writable) {
        await writable.close();
      } else {
        await saveBlob(memoryOutput.file(), plan.filename || opts.suggestedName, { kind, handle: opts.dirHandle });
      }
      toast("✓ 下载完成");
      return true;
    } catch (e) {
      try {
        if (writable) await writable.abort();
        else if (memoryOutput) await memoryOutput.abort();
        else if (sink && typeof sink.abort === "function") await sink.abort();
      } catch (e2) {}
      toast("✗ 下载失败：" + (e && e.message ? e.message : e));
      return false;
    }
  }

  // 一组小文件顺序保存（图文「全部」）：逐张落盘，某一张失败不影响已经存下的
  async function runSeries(plan, opts = {}) {
    const files = plan.files || [];
    const kind = plan.kind || "image";
    const dir = { kind, handle: opts.dirHandle };
    let saved = 0;
    for (let i = 0; i < files.length; i++) {
      const part = files[i];
      try {
        const resp = await nativeFetch(part.url, { credentials: part.credentials || "omit" });
        if (!resp.ok) throw new Error("HTTP " + resp.status);
        const payload = payloadFor(opts, { index: i + 1, total: files.length });
        const out = await embedBlob(await resp.blob(), payload, part.filename);
        await saveBlob(out, part.filename, dir);
        saved++;
        toast("已保存 " + saved + "/" + files.length);
      } catch (e) {
        toast("✗ 第 " + (i + 1) + " 张失败：" + (e && e.message ? e.message : e));
      }
    }
    if (saved) toast("✓ 下载完成 " + saved + "/" + files.length);
    return saved > 0;
  }

  return async function download(planOrPromise, opts = {}) {
    let writable = null;
    // 目录授权只能在点击的激活态里拿：先按已知类别要一次权限，拿不到就落默认下载目录
    const earlyKind = opts.fileKind || (opts.streamToDisk ? "video" : "");
    let dirKind = "";
    let dirHandle = null;
    if (earlyKind && hasDir(earlyKind)) {
      dirHandle = await grantDir(earlyKind);
      if (dirHandle) dirKind = earlyKind;
      else toast("✗ 目录未授权，本次保存到浏览器默认下载目录");
    }
    const meta = opts.meta || null;
    const site = (meta && meta.platform) || opts.site || "";
    let batch = null;
    let downloadedAt = "";
    // streamToDisk 走保存对话框时，点击激活期内就要给出建议文件名，所以先分配批次
    if (meta && opts.streamToDisk) {
      batch = await allocateBatch(dateStamp(), dirHandle, site, earlyKind || "video");
      downloadedAt = new Date().toISOString();
    }
    if (!dirKind && opts.streamToDisk && typeof globalThis.showSaveFilePicker === "function") {
      try {
        const base = opts.suggestedName || "";
        const suggested =
          meta && batch
            ? formatBaseName(namingFormat(site, earlyKind || "video"), meta, batch) + extOf(base)
            : base || undefined;
        const pickerOpts = suggested ? { suggestedName: suggested } : {};
        const handle = await globalThis.showSaveFilePicker(pickerOpts);
        writable = await handle.createWritable();
      } catch (e) {
        if (e && e.name === "AbortError") {
          toast("已取消下载");
          return false;
        }
      }
    }
    try {
      const guessedKind = earlyKind || (meta ? workKind(meta.item, meta.stream) : "") || "video";
      let plan = normalizeDownloadPlan(await planOrPromise, guessedKind);
      if (!plan) return false;
      const fileKind = plan.kind || guessedKind;
      const formatter = namingFormat(site, fileKind);
      // 点击时还不知道类别的（例如图文），解析出计划后再补一次授权（此时通常仍在激活期内）
      if (!dirKind && hasDir(fileKind)) {
        dirHandle = await grantDir(fileKind);
        if (dirHandle) dirKind = fileKind;
        else if (fileKind !== earlyKind) toast("✗ 目录未授权，本次保存到浏览器默认下载目录");
      }
      if (meta && !batch) {
        batch = await allocateBatch(dateStamp(), dirHandle, site, fileKind);
        downloadedAt = new Date().toISOString();
      }
      if (meta) plan = renamePlan(plan, batch, opts.suggestedName, meta, formatter);
      const ctx = { ...opts, fileKind, dirKind: dirKind || opts.dirKind, dirHandle, meta, batch, downloadedAt };
      if (plan.type === "series") {
        return await runSeries(plan, ctx);
      }
      if (plan.type === "fmp4") {
        return await runMerged(plan, writable, ctx);
      }
      if (plan.type === "hls") {
        return await runHls(plan, writable, ctx);
      }
      return await runSingle(plan, writable, ctx);
    } catch (e) {
      try {
        if (writable) await writable.abort();
      } catch (e2) {}
      toast("✗ 下载失败：" + e);
      return false;
    }
  };
}
