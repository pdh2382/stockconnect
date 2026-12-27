import { execFileSync, spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const mode = process.argv[2] ?? "demo";
if (!["demo", "smoke", "qa", "browser", "concurrency"].includes(mode)) {
  throw Error("지원하지 않는 실행 모드입니다.");
}
// Only the current Windows user can read these two local demo credentials.
const accounts = execFileSync("powershell.exe", [
  "-NoProfile", "-NonInteractive", "-Command",
  String.raw`$ErrorActionPreference='Stop'
  $accounts=foreach($i in 1,2){
    $cred=Import-Clixml -LiteralPath "$env:LOCALAPPDATA\StockConnect-demo-$i.clixml"
    @{email=$cred.UserName;pass=$cred.GetNetworkCredential().Password}
  }
  $accounts | ConvertTo-Json -Compress`,
], { windowsHide: true });
const args = mode === "concurrency"
  ? ["--env-file=.env.local", "tests/concurrency.mjs"]
  : ["tests/browser.mjs", "--" + mode];
const child = spawn(process.execPath, args, {
  cwd: fileURLToPath(new URL("../", import.meta.url)),
  stdio: ["pipe", "inherit", "inherit"],
});
child.stdin.end(accounts, () => accounts.fill(0));
child.on("exit", code => { process.exitCode = code ?? 1; });
