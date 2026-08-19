/**
 * 构建脚本：把前端 TypeScript 打包成 public/app.js，
 * 并生成 public/index.html
 *
 * 用法： npm run build
 */
import * as esbuild from "esbuild";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");

await esbuild.build({
  entryPoints: [path.join(root, "src/frontend/main.ts")],
  bundle: true,
  outfile: path.join(root, "public/app.js"),
  format: "esm",
  target: "es2019",
  minify: true,
  sourcemap: false,
  logLevel: "info",
});

console.log("[build] public/app.js 已生成");
