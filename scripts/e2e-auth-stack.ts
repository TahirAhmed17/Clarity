/**
 * Isolated local Supabase stack for the REAL-AUTH end-to-end tests (Phase 1).
 *
 *   npm run e2e:auth:stack          start (or reuse) the stack, apply migrations, seed synthetic data
 *   npm run e2e:auth:stack -- stop  stop it
 *
 * Safety: this is a SEPARATE project ("clarity-e2e", ports 584xx, its own Docker volumes) in
 * .e2e-supabase/. It never touches the developer's local Clarity database (55322). The CLI is run with
 * that directory as its working directory, `db reset` is never used, and migrations are applied only to
 * the hard-coded test database URL after asserting its port.
 */
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const ROOT = resolve(__dirname, "..");
const WORKDIR = join(ROOT, ".e2e-supabase");
const PORTS = { api: 58421, db: 58422, shadow: 58420, smtp: 58424 } as const;
const DB_URL = `postgresql://postgres:postgres@127.0.0.1:${PORTS.db}/postgres`;
const APP_URL = "http://localhost:3400";
const isWin = process.platform === "win32";

const CONFIG = {
  project_id: "clarity-e2e",
  api: { enabled: true, port: PORTS.api, schemas: ["public", "graphql_public"], extra_search_path: ["public", "extensions"], max_rows: 1000 },
  db: { port: PORTS.db, shadow_port: PORTS.shadow, major_version: 17, pooler: { enabled: false }, seed: { enabled: false } },
  realtime: { enabled: false },
  studio: { enabled: false },
  local_smtp: { enabled: true, port: PORTS.smtp },
  storage: { enabled: false, analytics: { enabled: false }, vector: { enabled: false } },
  edge_runtime: { enabled: false },
  analytics: { enabled: false },
  auth: {
    enabled: true,
    site_url: APP_URL,
    additional_redirect_urls: [`${APP_URL}/auth/callback`, `${APP_URL}/**`],
    jwt_expiry: 3600,
    enable_refresh_token_rotation: true,
    refresh_token_reuse_interval: 10,
    enable_signup: true,
    minimum_password_length: 8,
    rate_limit: { email_sent: 500, sign_in_sign_ups: 500, token_verifications: 500, token_refresh: 500 },
    email: { enabled: true, enable_confirmations: true, double_confirm_changes: true, max_frequency: "1s" },
    // Dummy, non-secret values: only used to check Clarity's redirect to the Google provider.
    external: { google: { enabled: true, client_id: "e2e-dummy-client-id.apps.googleusercontent.com", secret: "e2e-dummy-secret" } },
  },
};

function cli(args: string[], opts: { allowFail?: boolean } = {}) {
  const r = spawnSync("npx", ["supabase", ...args], { cwd: WORKDIR, encoding: "utf8", shell: isWin });
  if (r.status !== 0 && !opts.allowFail) {
    console.error(r.stdout, r.stderr);
    throw new Error(`supabase ${args.join(" ")} failed`);
  }
  return r.stdout;
}

function prepare() {
  mkdirSync(join(WORKDIR, "supabase", "migrations"), { recursive: true });
  writeFileSync(join(WORKDIR, "supabase", "config.jsonc"), JSON.stringify(CONFIG, null, 2));
  for (const f of readdirSync(join(WORKDIR, "supabase", "migrations"))) rmSync(join(WORKDIR, "supabase", "migrations", f), { force: true, recursive: true });
  for (const f of readdirSync(join(ROOT, "supabase", "migrations")).filter((n) => n.endsWith(".sql"))) {
    copyFileSync(join(ROOT, "supabase", "migrations", f), join(WORKDIR, "supabase", "migrations", f));
  }
}

function main() {
  if (process.argv.includes("stop")) {
    if (existsSync(WORKDIR)) cli(["stop"], { allowFail: true });
    console.log("Stopped the clarity-e2e stack.");
    return;
  }
  prepare();
  console.log("▸ Starting the isolated clarity-e2e Supabase stack (ports 584xx)…");
  cli(["start", "-x", "studio,storage-api,imgproxy,realtime,edge-runtime,logflare,vector,supavisor,postgres-meta"]);

  const status = cli(["status", "-o", "env"]);
  const env = Object.fromEntries(
    status
      .split(/\r?\n/)
      .map((l) => l.match(/^([A-Z_]+)="?(.*?)"?$/))
      .filter((m): m is RegExpMatchArray => !!m)
      .map((m) => [m[1], m[2]]),
  );
  const apiUrl = env.API_URL;
  const anonKey = env.ANON_KEY ?? env.PUBLISHABLE_KEY;
  const mailUrl = env.INBUCKET_URL ?? env.MAILPIT_URL ?? `http://127.0.0.1:${PORTS.smtp}`;
  if (!apiUrl?.includes(`:${PORTS.api}`) || !anonKey) throw new Error("Unexpected stack status: refusing to continue.");
  if (!env.DB_URL?.includes(`:${PORTS.db}/`)) throw new Error(`Stack DB is not on ${PORTS.db}: refusing to touch it.`);

  console.log("▸ Applying Clarity's migrations to the TEST database only…");
  if (!DB_URL.includes(`:${PORTS.db}/`)) throw new Error("Safety check failed.");
  const push = spawnSync("npx", ["supabase", "db", "push", "--db-url", DB_URL, "--include-all"], { cwd: WORKDIR, encoding: "utf8", shell: isWin, input: "y\n" });
  if (push.status !== 0) {
    console.error(push.stdout, push.stderr);
    throw new Error("Applying migrations to the test stack failed.");
  }

  console.log("▸ Seeding synthetic reference data…");
  const seed = spawnSync("npx", ["tsx", "scripts/db-seed.ts"], { cwd: ROOT, encoding: "utf8", shell: isWin, env: { ...process.env, DATABASE_URL: DB_URL } });
  if (seed.status !== 0) {
    console.error(seed.stdout, seed.stderr);
    throw new Error("Seeding the test stack failed.");
  }

  writeFileSync(
    join(WORKDIR, ".env.e2e"),
    [`E2E_DATABASE_URL=${DB_URL}`, `E2E_SUPABASE_URL=${apiUrl}`, `E2E_SUPABASE_ANON_KEY=${anonKey}`, `E2E_MAIL_URL=${mailUrl}`, `E2E_APP_URL=${APP_URL}`].join("\n") + "\n",
  );
  console.log(`▸ Ready. Auth API ${apiUrl} · mail ${mailUrl} · app will run at ${APP_URL}`);
}

main();
