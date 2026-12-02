// HLS 清单解析：只支持单码率的 media playlist（站点实测形态）。
// 加密/多码率/fMP4/字节区间都不支持——静默拼出来的 .ts 打不开，
// 用户只会拿到一个「下载完成」的坏文件，所以这里一律明确报错。
export function parsePlaylist(text, baseUrl, mediaOrigin) {
  const urls = [];
  const base = new URL(baseUrl);
  let media = null;
  if (mediaOrigin) {
    try {
      media = new URL(mediaOrigin);
    } catch (e) {}
  }
  for (const raw of String(text || "").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith("#")) {
      const tag = line.toUpperCase();
      if (tag.startsWith("#EXT-X-STREAM-INF")) throw new Error("暂不支持多码率清单（EXT-X-STREAM-INF）");
      if (tag.startsWith("#EXT-X-KEY") && !/METHOD=NONE/i.test(line)) {
        throw new Error("暂不支持加密视频（EXT-X-KEY）");
      }
      if (tag.startsWith("#EXT-X-MAP")) throw new Error("暂不支持 fMP4 分片（EXT-X-MAP）");
      if (tag.startsWith("#EXT-X-BYTERANGE")) throw new Error("暂不支持按字节区间分片（EXT-X-BYTERANGE）");
      continue;
    }
    const abs = new URL(line, base);
    // 站点会把清单和分片放在两个源上：清单源对分片只回一段 "OK"。
    // 只把「与清单同源」的分片换到播放器实际用的媒体源，跨源绝对地址保持原样。
    if (media && abs.origin === base.origin) urls.push(media.origin + abs.pathname + abs.search);
    else urls.push(abs.href);
  }
  if (!urls.length) throw new Error("清单里没有视频分片");
  return urls;
}
