// 通用媒体元数据规范参考实现：通过 git submodule 引入（vendor/media-meta）。
// Node 单测直接走 ESM re-export；构建时由 tools/build.mjs 读取 submodule 源码内联。
export * from "../../vendor/media-meta/src/index.js";
