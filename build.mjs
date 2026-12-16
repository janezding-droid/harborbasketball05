import { build } from "esbuild"; import fs from "fs";
const r = await build({ entryPoints: ["src/main.js"], bundle: true, minify: !process.argv.includes("--dev"), target: "es2020", loader: { ".glb": "binary", ".webp": "dataurl" }, write: false, legalComments: "none" });
const js = r.outputFiles[0].text.replace(/<\/script/g, "<\\/script"), html = fs.readFileSync("src/shell.html", "utf8");
fs.mkdirSync("docs", { recursive: true }); fs.writeFileSync("docs/index.html", html + "\n<script>" + js + "</script></body></html>\n"); fs.copyFileSync("THREE-LICENSE.txt", "docs/THREE-LICENSE.txt"); fs.writeFileSync("docs/.nojekyll", "");
console.log("docs/index.html", (fs.statSync("docs/index.html").size / 1048576).toFixed(2) + " MB");
