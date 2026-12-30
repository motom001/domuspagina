/**
 * Runs the server part of a site as a process of its own, behind Node's permission model: it reads only its own
 * version and its data folder, writes only the data folder, starts no other programs and loads no native code.
 * It listens on a random port of this machine that only DomusPagina forwards to.
 */
import { spawn, type ChildProcess } from "node:child_process";
import { createServer } from "node:net";

const MEMORY_MB = 256;
const LOG_LINES = 300;
const START_MS = 20_000;
const CALM_MS = 60_000;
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
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export class Runner {
  port = 0;
  state: "starting" | "running" | "stopped" | "failed" = "stopped";
  readonly program: Program;
  readonly log: string[];
  private child: ChildProcess | null = null;
  private ended = false;
  private crashes = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private readonly tell: (what: "crashed" | "recovered", reason: string) => void;

  /** `log`: lines of the site; handed on from version to version. `tell`: hears when the site ends by itself. */
  constructor(
    program: Program,
    log: string[] = [],
    tell: (what: "crashed" | "recovered", reason: string) => void = () => {},
  ) {
    this.program = program;
    this.log = log;
    this.tell = tell;
  }

  note(line: string): void {
    this.log.push(`${new Date().toISOString()} ${line.slice(0, 1000)}`);
    if (this.log.length > LOG_LINES) this.log.splice(0, this.log.length - LOG_LINES);
  }

  /** Resolves once the site answers; throws when it ends or stays silent. */
  async start(): Promise<void> {
    this.state = "starting";
    this.port = await freePort();
    if (this.ended) return;
    const { folder, start, data, env } = this.program;
    const child = spawn(
      process.execPath,
      [
        "--permission",
        `--allow-fs-read=${folder}`,
        `--allow-fs-read=${data}`,
        `--allow-fs-write=${data}`,
        ...(NODE_MAJOR >= 25 ? ["--allow-net"] : []),
        `--max-old-space-size=${MEMORY_MB}`,
        "--disable-warning=ExperimentalWarning",
        start,
      ],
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
    return this.kill();
  }
}
