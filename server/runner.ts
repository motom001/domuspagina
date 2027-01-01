/**
 * Runs the server part of a site as a process of its own, behind Node's permission model: it reads only its own
 * version and its data folder, writes only the data folder, starts no other programs and loads no native code.
 * It listens on a random port of this machine that only DomusPagina forwards to.
 *
 * Its limits are wide enough for every page that works, and catch one that does not: less right to the CPU than
 * DomusPagina, an end after minutes at full load, and a size for what it keeps in its data folder.
 */
import { spawn, type ChildProcess } from "node:child_process";
import { lstat, opendir, readFile } from "node:fs/promises";
import { createServer } from "node:net";
import { setPriority } from "node:os";
import { join } from "node:path";
import { siteDataMb } from "./settings.ts";

const MEMORY_MB = 256;
const LOG_LINES = 300;
const START_MS = 20_000;
const CALM_MS = 60_000;
/** Linux counts the CPU time of a process in hundredths of a second. */
const TICK_MS = 10;
/** Less right to the CPU than DomusPagina and the other programs: it gets what they leave. */
const NICE = 10;
const MB = 1024 * 1024;

export interface Limits {
  /** Full load is this share of one core or more … */
  readonly cpuShare: number;
  /** … and ends the site when it lasts this long without a break. */
  readonly cpuMs: number;
  /** What the data folder may hold, which is also the limit for a single file. */
  readonly dataMb: number;
  readonly dataFiles: number;
  /** Files and connections open at the same time. */
  readonly openFiles: number;
  /** How often CPU and data folder are looked at. */
  readonly lookMs: number;
}
export const LIMITS: Limits = {
  cpuShare: 0.8,
  cpuMs: 5 * 60_000,
  dataMb: siteDataMb,
  dataFiles: 20_000,
  openFiles: 1024,
  lookMs: 30_000,
};
const NODE_MAJOR = Number(process.versions.node.split(".")[0]);

export interface Program {
  readonly folder: string;
  readonly start: string;
  readonly data: string;
  readonly env: Readonly<Record<string, string>>;
}

const freePort = () =>
  new Promise<number>((resolve, reject) => {
    const probe = createServer();
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const address = probe.address();
      const port = typeof address === "object" && address ? address.port : 0;
      probe.close(() => resolve(port));
    });
  });

/** CPU time the process has used so far; null where the system does not say (it does on Linux). */
async function cpuMsOf(pid: number): Promise<number | null> {
  try {
    const stat = await readFile(`/proc/${pid}/stat`, "utf8");
    // The name in brackets may hold spaces, so count from its end: 12th and 13th field are user and system time.
    const fields = stat.slice(stat.lastIndexOf(")") + 2).split(" ");
    return (Number(fields[11]) + Number(fields[12])) * TICK_MS;
  } catch {
    return null;
  }
}

/** Does the folder hold more than it may? Stops counting as soon as it is clear. */
export async function tooFull(folder: string, limits: Limits): Promise<boolean> {
  let bytes = 0;
  let files = 0;
  const walk = async (at: string): Promise<boolean> => {
    for await (const entry of await opendir(at)) {
      const path = join(at, entry.name);
      if (entry.isDirectory()) {
        if (await walk(path)) return true;
        continue;
      }
      files += 1;
      // A file may be gone again by now.
      bytes += (await lstat(path).catch(() => null))?.size ?? 0;
      if (files > limits.dataFiles || bytes > limits.dataMb * MB) return true;
    }
    return false;
  };
  return walk(folder).catch(() => false);
}

/** What the person reads in the log of the site. */
const full = ({ dataMb, dataFiles }: Limits) =>
  `The data folder of the site holds more than ${dataMb} MB or ${dataFiles} files. Clear it, or allow more with DOMUSPAGINA_SITE_DATA_MB, then restart the site.`;

/** `sh` sets what only a process can set for itself, then becomes node. Windows has no such limits. */
const limited = ({ openFiles, dataMb }: Limits, args: readonly string[]): [string, string[]] =>
  process.platform === "win32"
    ? [process.execPath, [...args]]
    : [
        "/bin/sh",
        [
          "-c",
          // First tried in brackets: where the system allows less already, that stays. -f counts blocks of 512 bytes.
          `for limit in "-c 0" "-n ${openFiles}" "-f ${dataMb * 2048}"; do (ulimit $limit) 2>/dev/null && ulimit $limit; done; exec "$0" "$@"`,
          process.execPath,
          ...args,
        ],
      ];

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export type Tell = (
  what: "crashed" | "recovered" | "over-cpu" | "over-data",
  reason: string,
) => void;

export class Runner {
  port = 0;
  state: "starting" | "running" | "stopped" | "failed" = "stopped";
  readonly program: Program;
  readonly log: string[];
  private child: ChildProcess | null = null;
  private ended = false;
  private crashes = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private watcher: ReturnType<typeof setInterval> | null = null;
  private readonly tell: Tell;
  private readonly limits: Limits;

  /** `log`: lines of the site; handed on from version to version. `tell`: hears when the site ends by itself. */
  constructor(
    program: Program,
    log: string[] = [],
    tell: Tell = () => {},
    limits: Limits = LIMITS,
  ) {
    this.program = program;
    this.log = log;
    this.tell = tell;
    this.limits = limits;
  }

  note(line: string): void {
    this.log.push(`${new Date().toISOString()} ${line.slice(0, 1000)}`);
    if (this.log.length > LOG_LINES) this.log.splice(0, this.log.length - LOG_LINES);
  }

  /** Resolves once the site answers; throws when it ends or stays silent. */
  async start(): Promise<void> {
    this.state = "starting";
    const { folder, start, data, env } = this.program;
    if (await tooFull(data, this.limits)) {
      this.state = "failed";
      this.note(full(this.limits));
      throw new Error(full(this.limits));
    }
    this.port = await freePort();
    if (this.ended) return;
    const child = spawn(
      ...limited(this.limits, [
        "--permission",
        `--allow-fs-read=${folder}`,
        `--allow-fs-read=${data}`,
        `--allow-fs-write=${data}`,
        ...(NODE_MAJOR >= 25 ? ["--allow-net"] : []),
        `--max-old-space-size=${MEMORY_MB}`,
        "--disable-warning=ExperimentalWarning",
        start,
      ]),
      {
        cwd: folder,
        // Only what the site needs: nothing of DomusPagina's own environment.
        env: {
          ...env,
          TZ: process.env.TZ ?? "UTC",
          NODE_ENV: "production",
          SITE_PORT: String(this.port),
          SITE_DATA: data,
        },
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
    this.child = child;
    try {
      if (child.pid) setPriority(child.pid, NICE);
    } catch {
      // Not every system allows it; the other limits hold all the same.
    }
    for (const stream of [child.stdout, child.stderr]) {
      let rest = "";
      stream.setEncoding("utf8");
      stream.on("data", (chunk: string) => {
        const lines = (rest + chunk).split("\n");
        rest = (lines.pop() ?? "").slice(-2000);
        for (const line of lines) if (line.trim()) this.note(line);
      });
    }
    let gone: string | null = null;
    child.once("error", (e) => (gone = e.message));
    child.once("exit", (code, signal) => {
      gone = signal ?? `code ${code}`;
      if (this.child !== child) return;
      this.child = null;
      if (this.ended || this.state !== "running") return;
      this.note(`The site ended (${gone}) and starts again.`);
      this.tell("crashed", gone);
      this.unwatch();
      this.again();
    });
    const until = Date.now() + START_MS;
    while (!gone && !this.ended && Date.now() < until) {
      try {
        const answer = await fetch(`http://127.0.0.1:${this.port}/`, {
          redirect: "manual",
          signal: AbortSignal.timeout(5000),
        });
        await answer.body?.cancel();
        this.state = "running";
        const calm = setTimeout(() => (this.crashes = 0), CALM_MS);
        calm.unref();
        this.watch(child);
        return;
      } catch {
        await wait(100);
      }
    }
    if (this.ended) return;
    const reason = gone
      ? `The site ended while starting (${gone}).`
      : `The site did not answer on SITE_PORT within ${START_MS / 1000} seconds.`;
    this.note(reason);
    this.state = "failed";
    void this.kill();
    throw new Error(reason);
  }

  private unwatch(): void {
    if (this.watcher) clearInterval(this.watcher);
    this.watcher = null;
  }

  /** Looks at CPU and data folder while the site runs. */
  private watch(child: ChildProcess): void {
    this.unwatch();
    const { lookMs, cpuShare, cpuMs } = this.limits;
    let before: { at: number; cpu: number } | null = null;
    let busySince: number | null = null;
    let looking = false;
    const look = async () => {
      const cpu = child.pid ? await cpuMsOf(child.pid) : null;
      const at = Date.now();
      if (cpu !== null) {
        const busy = before !== null && (cpu - before.cpu) / (at - before.at) >= cpuShare;
        busySince = busy ? (busySince ?? before?.at ?? at) : null;
        before = { at, cpu };
      }
      const over = await tooFull(this.program.data, this.limits);
      // Meanwhile it may have ended, or another version has taken over.
      if (this.ended || this.child !== child || this.state !== "running") return;
      if (over) {
        this.note(full(this.limits));
        this.tell("over-data", full(this.limits));
        this.unwatch();
        this.state = "failed";
        void this.kill();
      } else if (busySince !== null && at - busySince >= cpuMs) {
        const reason = `The site kept the CPU busy for ${Math.round(cpuMs / 60_000)} minutes without a break.`;
        this.note(`${reason} It was stopped and starts again in a few minutes.`);
        this.tell("over-cpu", reason);
        this.unwatch();
        void this.kill();
        // It would most likely do the same again, so it gets the longest pause.
        this.crashes = 9;
        this.again();
      }
    };
    this.watcher = setInterval(() => {
      if (looking) return;
      looking = true;
      look().finally(() => (looking = false));
    }, lookMs);
    this.watcher.unref();
  }

  /** After a crash: again with growing pauses, up to five minutes. */
  private again(): void {
    this.state = "starting";
    this.crashes += 1;
    const pause = Math.min(300_000, 1000 * 2 ** Math.min(this.crashes, 9));
    this.timer = setTimeout(() => {
      this.start().then(
        () => {
          if (this.state === "running") this.tell("recovered", "");
        },
        () => {
          if (!this.ended) this.again();
        },
      );
    }, pause);
    this.timer.unref();
  }

  private kill(): Promise<void> {
    const child = this.child;
    this.child = null;
    if (!child) return Promise.resolve();
    child.kill("SIGTERM");
    const hard = setTimeout(() => child.kill("SIGKILL"), 5000);
    hard.unref();
    return new Promise((resolve) =>
      child.once("exit", () => {
        clearTimeout(hard);
        resolve();
      }),
    );
  }

  /** Resolves once the process is gone. */
  stop(): Promise<void> {
    this.ended = true;
    this.state = "stopped";
    if (this.timer) clearTimeout(this.timer);
    this.unwatch();
    return this.kill();
  }
}
