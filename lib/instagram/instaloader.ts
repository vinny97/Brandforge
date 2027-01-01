import "server-only";

import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { getServerEnvironment } from "@/lib/config/env";

export type InstaloaderMediaType = "IMAGE" | "CAROUSEL" | "VIDEO" | "REEL";

export type InstaloaderPost = {
  shortcode: string;
  mediaId: string | null;
  url: string;
  caption: string;
  mediaType: InstaloaderMediaType;
  productType: string | null;
  takenAt: string | null;
  imageUrl: string | null;
  jsonPath: string;
  localImagePaths: string[];
  width: number | null;
  height: number | null;
  videoDurationSeconds: number | null;
  likeCount: number | null;
  commentCount: number | null;
  playCount: number | null;
  isVideo: boolean;
};

export type InstaloaderProfileData = {
  username: string | null;
  userId: string | null;
  fullName: string | null;
  biography: string | null;
  followers: number | null;
  following: number | null;
  postCount: number | null;
  isPrivate: boolean | null;
  isVerified: boolean | null;
  profilePicUrl: string | null;
};

export type InstaloaderCollectResult = {
  posts: InstaloaderPost[];
  profile: InstaloaderProfileData | null;
  stderr: string;
  stdout: string;
  workDir: string;
  cleanup: () => Promise<void>;
};

export type InstaloaderCollectOptions = {
  handle: string;
  count: number;
  workDir?: string;
  binary?: string;
  sessionfile?: string;
  username?: string;
  password?: string;
  timeoutMs?: number;
};

type UnknownRecord = Record<string, unknown>;

function record(value: unknown): UnknownRecord {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as UnknownRecord)
    : {};
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function numberValue(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function boolValue(value: unknown): boolean | null {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    if (/^(true|1|yes)$/i.test(value.trim())) return true;
    if (/^(false|0|no)$/i.test(value.trim())) return false;
  }
  return null;
}

function firstString(...values: unknown[]): string | null {
  for (const value of values) {
    const cleaned = text(value);
    if (cleaned) return cleaned;
  }
  return null;
}

function parseCaption(node: UnknownRecord): string {
  const edges = record(node.edge_media_to_caption).edges;
  if (Array.isArray(edges)) {
    for (const edge of edges) {
      const caption = text(record(record(edge).node).text);
      if (caption) return caption;
    }
  }
  if (typeof node.caption === "string") return node.caption.trim();
  const captionNode = record(node.caption);
  const captionText = text(captionNode.text);
  if (captionText) return captionText;
  if (typeof node.accessibility_caption === "string") {
    return node.accessibility_caption.trim();
  }
  return "";
}

function parseTakenAt(node: UnknownRecord): string | null {
  const timestamp = numberValue(
    node.taken_at_timestamp ?? node.taken_at ?? node.date_utc,
  );
  if (timestamp !== null && timestamp > 0) {
    const millis = timestamp > 10_000_000_000 ? timestamp : timestamp * 1000;
    const date = new Date(millis);
    if (!Number.isNaN(date.getTime())) return date.toISOString();
  }
  const raw = text(node.taken_at_timestamp ?? node.date_utc ?? node.taken_at);
  if (raw) {
    const date = new Date(raw);
    if (!Number.isNaN(date.getTime())) return date.toISOString();
  }
  return null;
}

function displayImageUrl(node: UnknownRecord): string | null {
  const resources = Array.isArray(node.display_resources)
    ? node.display_resources
    : [];
  const scored = resources
    .map((entry) => {
      const resource = record(entry);
      return {
        url: text(resource.src ?? resource.url),
        width: numberValue(resource.config_width ?? resource.width) ?? 0,
        height: numberValue(resource.config_height ?? resource.height) ?? 0,
      };
    })
    .filter((entry) => entry.url)
    .sort((a, b) => b.width * b.height - a.width * a.height);
  const candidates = record(node.image_versions2).candidates;
  const candidateUrl = (Array.isArray(candidates) ? candidates : [])
    .map((entry) => {
      const candidate = record(entry);
      return {
        url: text(candidate.url ?? candidate.src),
        area:
          (numberValue(candidate.width) ?? 0) *
          (numberValue(candidate.height) ?? 0),
      };
    })
    .filter((entry) => entry.url)
    .sort((a, b) => b.area - a.area)[0]?.url;
  return (
    scored[0]?.url ||
    candidateUrl ||
    firstString(node.display_url, node.thumbnail_src, node.thumbnail_url)
  );
}

function parseDimensions(node: UnknownRecord): {
  width: number | null;
  height: number | null;
} {
  const dimensions = record(node.dimensions);
  let width = numberValue(dimensions.width);
  let height = numberValue(dimensions.height);
  if ((!width || !height) && Array.isArray(node.display_resources)) {
    const best = [...node.display_resources]
      .map(record)
      .sort(
        (a, b) =>
          (numberValue(b.config_width) ?? 0) -
          (numberValue(a.config_width) ?? 0),
      )[0];
    if (best) {
      width = width ?? numberValue(best.config_width ?? best.width);
      height = height ?? numberValue(best.config_height ?? best.height);
    }
  }
  return { width, height };
}

function inferMediaType(node: UnknownRecord): InstaloaderMediaType {
  const typename = text(node.__typename ?? node.typename).toLowerCase();
  const productType = text(node.product_type).toLowerCase();
  const isVideo = boolValue(node.is_video) === true;
  if (productType === "clips" || productType === "reel" || productType === "reels") {
    return "REEL";
  }
  if (
    typename === "graphsidecar" ||
    Array.isArray(record(node.edge_sidecar_to_children).edges)
  ) {
    return "CAROUSEL";
  }
  if (typename === "graphvideo" || isVideo) return "VIDEO";
  return "IMAGE";
}

/** Extracts a normalised post from one Instaloader post JSON structure. */
export function parseInstaloaderPostJson(
  raw: unknown,
  jsonPath = "",
): InstaloaderPost | null {
  const root = record(raw);
  const instaloader = record(root.instaloader);
  const nodeType = text(instaloader.node_type);
  if (nodeType && nodeType !== "Post") return null;
  const node = record(root.node ?? root);
  const shortcode = text(node.shortcode ?? node.code);
  const mediaId = text(node.id ?? node.media_id);
  if (!shortcode && !mediaId) return null;
  const code = shortcode || mediaId;
  const mediaType = inferMediaType(node);
  const productTypeRaw = text(node.product_type).toUpperCase();
  const { width, height } = parseDimensions(node);
  const likeCount =
    numberValue(record(node.edge_media_preview_like).count) ??
    numberValue(node.like_count);
  const commentCount =
    numberValue(record(node.edge_media_to_comment).count) ??
    numberValue(record(node.edge_media_to_parent_comment).count) ??
    numberValue(node.comment_count);
  const playCount =
    numberValue(node.video_play_count) ??
    numberValue(node.video_view_count) ??
    numberValue(node.play_count);

  return {
    shortcode: code,
    mediaId: mediaId || null,
    url:
      mediaType === "REEL"
        ? `https://www.instagram.com/reel/${code}/`
        : `https://www.instagram.com/p/${code}/`,
    caption: parseCaption(node),
    mediaType,
    productType: productTypeRaw || null,
    takenAt: parseTakenAt(node),
    imageUrl: displayImageUrl(node),
    jsonPath,
    localImagePaths: [],
    width,
    height,
    videoDurationSeconds: numberValue(
      node.video_duration ?? node.video_duration_seconds,
    ),
    likeCount,
    commentCount,
    playCount,
    isVideo: boolValue(node.is_video) === true || mediaType === "VIDEO" || mediaType === "REEL",
  };
}

export function parseInstaloaderProfileJson(
  raw: unknown,
): InstaloaderProfileData | null {
  const root = record(raw);
  const instaloader = record(root.instaloader);
  const nodeType = text(instaloader.node_type);
  if (nodeType && nodeType !== "Profile") return null;
  const node = record(root.node ?? root);
  const username = text(node.username);
  if (!username && !text(node.id)) return null;
  return {
    username: username || null,
    userId: firstString(node.id, node.user_id),
    fullName: firstString(node.full_name),
    biography: firstString(node.biography),
    followers: numberValue(
      record(node.edge_followed_by).count ??
        node.followers ??
        node.follower_count,
    ),
    following: numberValue(
      record(node.edge_follow).count ??
        node.following ??
        node.followee_count,
    ),
    postCount: numberValue(
      record(node.edge_owner_to_timeline_media).count ??
        node.mediacount ??
        node.post_count,
    ),
    isPrivate: boolValue(node.is_private),
    isVerified: boolValue(node.is_verified),
    profilePicUrl: firstString(
      node.profile_pic_url_hd,
      node.profile_pic_url,
    ),
  };
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function walkFiles(root: string): Promise<string[]> {
  const results: string[] = [];
  async function visit(dir: string) {
    const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        await visit(full);
      } else if (entry.isFile()) {
        results.push(full);
      }
    }
  }
  await visit(root);
  return results;
}

function mediaSuffix(pathname: string, shortcode: string): number {
  const base = path.basename(pathname, path.extname(pathname));
  if (base === shortcode) return 0;
  const match = base.match(/_(\d+)$/);
  return match ? Number(match[1]) : Number.MAX_SAFE_INTEGER;
}

export function resolveInstaloaderBinary(preferred?: string): string {
  const explicit = preferred?.trim() || process.env.INSTALOADER_BIN?.trim();
  if (explicit && explicit !== "instaloader") return explicit;
  const homebrew = "/opt/homebrew/bin/instaloader";
  if (process.platform !== "win32" && existsSync(homebrew)) return homebrew;
  return explicit || "instaloader";
}

export function buildInstaloaderArgs(input: {
  handle: string;
  count: number;
  sessionfile?: string;
  username?: string;
  password?: string;
  requestTimeoutSeconds?: number;
}): string[] {
  const args = [
    "--no-profile-pic",
    "--no-videos",
    "--no-captions",
    "--no-compress-json",
    "--quiet",
    "--max-connection-attempts",
    "1",
    "--request-timeout",
    String(Math.max(3, Math.floor(input.requestTimeoutSeconds ?? 20))),
    "--count",
    String(Math.max(1, Math.floor(input.count))),
    "--dirname-pattern",
    "{target}",
    "--filename-pattern",
    "{shortcode}",
  ];
  if (input.username?.trim()) {
    args.push("--login", input.username.trim());
  }
  if (input.sessionfile?.trim()) {
    args.push("--sessionfile", input.sessionfile.trim());
  }
  if (input.password?.trim()) {
    args.push("--password", input.password.trim());
  }
  args.push(input.handle.replace(/^@/, "").trim());
  return args;
}

function runProcess(input: {
  binary: string;
  args: string[];
  cwd: string;
  timeoutMs: number;
  stopWhen?: () => Promise<boolean>;
}): Promise<{
  exitCode: number | null;
  stdout: string;
  stderr: string;
  stoppedEarly: boolean;
}> {
  return new Promise((resolve, reject) => {
    const child = spawn(input.binary, input.args, {
      cwd: input.cwd,
      env: { ...process.env, PYTHONUNBUFFERED: "1" },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    let settled = false;
    let stoppedEarly = false;
    const append = (target: "stdout" | "stderr", chunk: Buffer) => {
      const next = chunk.toString("utf8");
      if (target === "stdout") {
        stdout = `${stdout}${next}`.slice(-32_000);
      } else {
        stderr = `${stderr}${next}`.slice(-32_000);
      }
    };
    // Instaloader 4.16 ignores --count when downloading profiles, so poll the
    // output directory and terminate once enough post sidecars are on disk.
    const poll =
      input.stopWhen &&
      setInterval(async () => {
        if (settled || stoppedEarly) return;
        try {
          if (await input.stopWhen?.()) {
            stoppedEarly = true;
            child.kill("SIGTERM");
            setTimeout(() => {
              if (!settled) child.kill("SIGKILL");
            }, 2_000).unref();
          }
        } catch {
          // Ignore transient filesystem races while Instaloader writes files.
        }
      }, 400);
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      if (poll) clearInterval(poll);
      child.kill("SIGTERM");
      setTimeout(() => child.kill("SIGKILL"), 2_000).unref();
      reject(
        new Error(
          `Instaloader timed out after ${Math.round(input.timeoutMs / 1000)}s.${stderr ? ` ${stderr.slice(-300)}` : ""}`,
        ),
      );
    }, input.timeoutMs);
    child.stdout.on("data", (chunk: Buffer) => append("stdout", chunk));
    child.stderr.on("data", (chunk: Buffer) => append("stderr", chunk));
    child.on("error", (error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (poll) clearInterval(poll);
      reject(
        new Error(
          `Could not start Instaloader (${input.binary}): ${error.message}`,
        ),
      );
    });
    child.on("close", (exitCode) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (poll) clearInterval(poll);
      resolve({ exitCode, stdout, stderr, stoppedEarly });
    });
  });
}

/**
 * Downloads recent posts for one public/accessible Instagram profile using
 * the locally installed Instaloader CLI into a temporary work directory.
 * Callers must invoke `cleanup()` after reading the media files.
 */
export async function collectInstaloaderProfilePosts(
  input: InstaloaderCollectOptions,
): Promise<InstaloaderCollectResult> {
  const handle = input.handle.replace(/^@/, "").trim().toLowerCase();
  if (!/^[a-z0-9._]{1,30}$/.test(handle)) {
    throw new Error(`Invalid Instagram handle: ${input.handle}`);
  }
  const env = getServerEnvironment();
  const ownsWorkDir = !input.workDir;
  const workDir =
    input.workDir ??
    (await mkdtemp(path.join(tmpdir(), `brandforge-instagram-${handle}-`)));
  await mkdir(workDir, { recursive: true });
  const cleanup = async () => {
    if (ownsWorkDir) {
      await rm(workDir, { recursive: true, force: true }).catch(() => {});
    }
  };

  try {
    const binary = resolveInstaloaderBinary(input.binary);
    const username = input.username ?? env.INSTALOADER_LOGIN_USERNAME;
    const password = input.password ?? env.INSTALOADER_PASSWORD;
    let sessionfile = input.sessionfile ?? env.INSTALOADER_SESSIONFILE;
    if (!sessionfile && env.INSTALOADER_SESSIONFILE_BASE64?.trim()) {
      const decoded = Buffer.from(
        env.INSTALOADER_SESSIONFILE_BASE64.trim(),
        "base64",
      );
      if (!decoded.byteLength) {
        throw new Error("INSTALOADER_SESSIONFILE_BASE64 did not decode to a session file.");
      }
      sessionfile = path.join(workDir, ".instaloader-session");
      await writeFile(sessionfile, decoded, { mode: 0o600 });
    }
    if (!sessionfile && username) {
      // Persist password/login sessions across runs on the same instance.
      const safeUsername = username.replace(/[^a-zA-Z0-9._-]/g, "_");
      sessionfile = path.join(tmpdir(), `.instaloader-session-${safeUsername}`);
    }
    const hasSessionFile = Boolean(sessionfile && existsSync(sessionfile));
    const hasPasswordLogin = Boolean(username && password);
    if (env.INSTALOADER_ALLOW_ANONYMOUS !== "true") {
      if (sessionfile && !hasSessionFile && !hasPasswordLogin) {
        throw new Error(
          `Instaloader session file was not found at ${sessionfile}. Configure INSTALOADER_SESSIONFILE_BASE64 or mount the session file before enabling the pipeline.`,
        );
      }
      if (!sessionfile && !hasPasswordLogin) {
        throw new Error(
          "Instaloader authentication is not configured. Set INSTALOADER_LOGIN_USERNAME plus INSTALOADER_SESSIONFILE / INSTALOADER_SESSIONFILE_BASE64 (or INSTALOADER_PASSWORD), or set INSTALOADER_ALLOW_ANONYMOUS=true for local anonymous experiments.",
        );
      }
      if (sessionfile && !username) {
        throw new Error(
          "INSTALOADER_LOGIN_USERNAME is required when using an Instaloader session file.",
        );
      }
    }
    const args = buildInstaloaderArgs({
      handle,
      count: input.count,
      username,
      password,
      sessionfile,
      requestTimeoutSeconds: env.INSTALOADER_REQUEST_TIMEOUT_SECONDS,
    });
    const seenJsonPaths = new Set<string>();
    let discoveredPostJsonCount = 0;
    const run = await runProcess({
      binary,
      args,
      cwd: workDir,
      timeoutMs: input.timeoutMs ?? 180_000,
      stopWhen: async () => {
        if (discoveredPostJsonCount >= input.count) return true;
        const files = await walkFiles(workDir);
        for (const file of files) {
          if (!file.endsWith(".json") || seenJsonPaths.has(file)) continue;
          seenJsonPaths.add(file);
          try {
            const raw = JSON.parse(await readFile(file, "utf8")) as unknown;
            if (parseInstaloaderPostJson(raw, file)) discoveredPostJsonCount += 1;
          } catch {
            // Sidecar may still be mid-write; leave it unseen for the next poll.
            seenJsonPaths.delete(file);
          }
        }
        return discoveredPostJsonCount >= input.count;
      },
    });

    const files = await walkFiles(workDir);
    const jsonFiles = files.filter((file) => file.endsWith(".json"));
    const mediaFiles = files.filter((file) =>
      /\.(jpe?g|png|webp)$/i.test(file),
    );
    const posts: InstaloaderPost[] = [];
    let profile: InstaloaderProfileData | null = null;

    for (const jsonPath of jsonFiles) {
      try {
        const raw = JSON.parse(await readFile(jsonPath, "utf8")) as unknown;
        const post = parseInstaloaderPostJson(raw, jsonPath);
        if (post) {
          const dir = path.dirname(jsonPath);
          const shortcode = post.shortcode;
          const matcher = new RegExp(
            `^${escapeRegExp(shortcode)}(?:_\\d+)?\\.(?:jpe?g|png|webp)$`,
            "i",
          );
          post.localImagePaths = mediaFiles
            .filter(
              (file) =>
                path.dirname(file) === dir &&
                matcher.test(path.basename(file)),
            )
            .sort((a, b) => mediaSuffix(a, shortcode) - mediaSuffix(b, shortcode));
          posts.push(post);
          continue;
        }
        const parsedProfile = parseInstaloaderProfileJson(raw);
        if (parsedProfile) profile = parsedProfile;
      } catch {
        // Ignore malformed sidecar JSON and continue with valid posts.
      }
    }

    posts.sort((a, b) => {
      const aTime = a.takenAt ? Date.parse(a.takenAt) : 0;
      const bTime = b.takenAt ? Date.parse(b.takenAt) : 0;
      return bTime - aTime || a.shortcode.localeCompare(b.shortcode);
    });
    const limited = posts.slice(0, Math.max(1, input.count));

    const runOutput = `${run.stderr}\n${run.stdout}`;
    if (
      !limited.length &&
      (run.exitCode !== 0 ||
        /redirected to login page|login required/i.test(runOutput))
    ) {
      const detail = (run.stderr || run.stdout).trim().slice(-600);
      throw new Error(
        `Instaloader failed for @${handle} (exit ${run.exitCode ?? "unknown"})${detail ? `: ${detail}` : ""}`,
      );
    }

    return {
      posts: limited,
      profile,
      stderr: run.stderr,
      stdout: run.stdout,
      workDir,
      cleanup,
    };
  } catch (error) {
    await cleanup();
    throw error;
  }
}

/** Small debug helper to write fixture JSON into a work directory. */
export async function writeInstaloaderFixture(
  filePath: string,
  json: unknown,
): Promise<void> {
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, JSON.stringify(json, null, 2), "utf8");
}
