// Проверка синтаксиса всех JS-файлов клиента без сторонних зависимостей.
import { execFileSync } from "node:child_process";
import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const roots = ["src", "scripts", "vite.config.js"];
const files = [];

function walk(path) {
  if (statSync(path).isDirectory()) {
    for (const name of readdirSync(path)) walk(join(path, name));
  } else if (path.endsWith(".js")) {
    files.push(path);
  }
}

roots.forEach(walk);
let failed = 0;
for (const file of files) {
  try {
    execFileSync(process.execPath, ["--check", file], { stdio: "pipe" });
  } catch (error) {
    failed += 1;
    console.error(`✗ ${file}\n${error.stderr}`);
  }
}
console.log(`Проверено файлов: ${files.length}, с ошибками: ${failed}`);
process.exit(failed ? 1 : 0);
