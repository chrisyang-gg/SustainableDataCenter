import { spawn } from "node:child_process";

// Adapt preview launcher options to the Next.js CLI.
const supplied = process.argv.slice(2);
const args = ["dev", "--hostname", "0.0.0.0", "--port", "3847"];
for (const arg of supplied) {
  if (arg === "--strictPort") continue;
  args.push(arg === "--host" ? "--hostname" : arg);
}
const child = spawn(process.execPath, ["node_modules/next/dist/bin/next", ...args], {
  stdio: "inherit",
});
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => child.kill(signal));
}
child.on("exit", (code) => process.exit(code ?? 1));
