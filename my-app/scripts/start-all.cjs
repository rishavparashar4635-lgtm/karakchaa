const { spawn } = require("child_process");
const os = require("os");
const path = require("path");

const COLORS = {
  reset: "\x1b[0m",
  green: "\x1b[32m",
  cyan: "\x1b[36m",
  magenta: "\x1b[35m",
  white: "\x1b[37m",
};

const services = [
  {
    key: "backend",
    label: "BACKEND",
    color: COLORS.green,
    command: "npm",
    args: ["run", "dev:backend"],
    delayMs: 0,
  },
  {
    key: "myapp",
    label: "MY-APP",
    color: COLORS.cyan,
    command: "npm",
    args: ["run", "dev:app"],
    delayMs: 1500,
  },
  {
    key: "digitalmenu",
    label: "DIGITALMENU",
    color: COLORS.magenta,
    command: "npm",
    args: ["run", "dev:digitalmenu"],
    delayMs: 3000,
  },
];

const links = {
  backend: { local: "http://localhost:5000", network: null, ready: false },
  myapp: { local: null, network: null, ready: false },
  digitalmenu: { local: null, network: null, ready: false },
};

const children = [];
let shuttingDown = false;
let linksPrinted = false;

function getNetworkIp() {
  const nets = os.networkInterfaces();
  const entries = Object.values(nets).flat().filter(Boolean);
  const ipv4 = entries.find((iface) => iface.family === "IPv4" && !iface.internal);
  return ipv4 ? ipv4.address : "localhost";
}

function printLine(service, line) {
  process.stdout.write(`${service.color}[${service.label}]${COLORS.reset} ${line}\n`);
}

function maybePrintFinalLinks() {
  if (linksPrinted) return;
  const ready =
    links.backend.ready &&
    links.myapp.local &&
    links.myapp.network &&
    links.digitalmenu.local &&
    links.digitalmenu.network;

  if (!ready) return;

  linksPrinted = true;
  const ip = getNetworkIp();
  links.backend.network = `http://${ip}:5000`;

  console.log("");
  console.log(`${COLORS.white}===================== ALL LINKS (FINAL) =====================${COLORS.reset}`);
  console.log(`Backend Local      : ${links.backend.local}`);
  console.log(`Backend Network    : ${links.backend.network}`);
  console.log(`My-App Local       : ${links.myapp.local}`);
  console.log(`My-App Network     : ${links.myapp.network}`);
  console.log(`DigitalMenu Local  : ${links.digitalmenu.local}`);
  console.log(`DigitalMenu Network: ${links.digitalmenu.network}`);
  console.log(`${COLORS.white}=============================================================${COLORS.reset}`);
  console.log("");
}

function extractLinks(serviceKey, line) {
  const localMatch = line.match(/Local:\s+(https?:\/\/\S+)/i);
  const networkMatch = line.match(/Network:\s+(https?:\/\/\S+)/i);

  if (localMatch) links[serviceKey].local = localMatch[1];
  if (networkMatch) links[serviceKey].network = networkMatch[1];
  if (serviceKey === "backend" && /running on port\s+5000/i.test(line)) {
    links.backend.ready = true;
  }

  maybePrintFinalLinks();
}

function streamWithPrefix(service, stream) {
  let buffer = "";
  stream.on("data", (chunk) => {
    buffer += chunk.toString();
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() || "";

    for (const line of lines) {
      if (!line.trim()) continue;
      printLine(service, line);
      extractLinks(service.key, line);
    }
  });
}

function killAll(signal = "SIGTERM") {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const child of children) {
    if (!child.killed) child.kill(signal);
  }
}

for (const service of services) {
  setTimeout(() => {
    if (shuttingDown) return;

    const child = spawn(service.command, service.args, {
      cwd: path.resolve(__dirname, ".."),
      shell: true,
      stdio: ["inherit", "pipe", "pipe"],
    });
    children.push(child);

    streamWithPrefix(service, child.stdout);
    streamWithPrefix(service, child.stderr);

    child.on("exit", (code) => {
      if (!shuttingDown && code && code !== 0) {
        console.error(`${service.label} exited with code ${code}`);
        killAll("SIGTERM");
        process.exitCode = code;
      }
    });
  }, service.delayMs);
}

process.on("SIGINT", () => {
  killAll("SIGINT");
  process.exit(0);
});

process.on("SIGTERM", () => {
  killAll("SIGTERM");
  process.exit(0);
});
