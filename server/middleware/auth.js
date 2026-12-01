"use strict";

/**
 * Authentication for the whole server. Every request needs a valid key
 * (X-API-Key) or a dashboard session, except the few public paths below.
 * SUPERCLI_SERVER_OPEN=1 turns authentication off; stored settings can't.
 */

const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { getSettings } = require("../services/pluginsService");

const SESSION_COOKIE = "sc_session";
const SESSION_TTL_MS = 12 * 3600 * 1000;
const MIN_ADMIN_KEY_LENGTH = 24;
const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

const sessions = new Map(); // session token -> { keyHash, expires }
let adminKey = null;

const sha256 = (value) => crypto.createHash("sha256").update(String(value)).digest();
const isOpen = () => process.env.SUPERCLI_SERVER_OPEN === "1";

function adminKeyFile() {
  return path.resolve(process.env.SUPERCLI_STORAGE_DIR || "./supercli_storage", "admin-key");
}

/** The bootstrap key: SUPERCLI_ADMIN_KEY, or one generated into the storage dir. */
function loadAdminKey() {
  if (adminKey) return { key: adminKey };
  const fromEnv = process.env.SUPERCLI_ADMIN_KEY;
  if (fromEnv) {
    if (fromEnv.length < MIN_ADMIN_KEY_LENGTH) {
      throw new Error(`SUPERCLI_ADMIN_KEY must be at least ${MIN_ADMIN_KEY_LENGTH} characters`);
    }
    adminKey = fromEnv;
    return { key: adminKey };
  }
  const file = adminKeyFile();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  try {
    fs.writeFileSync(file, crypto.randomBytes(32).toString("hex") + "\n", { mode: 0o600, flag: "wx" });
  } catch (err) {
    if (err.code !== "EEXIST") throw err;
  }
  const stored = fs.readFileSync(file, "utf-8").trim();
  if (stored.length < MIN_ADMIN_KEY_LENGTH) throw new Error(`Admin key file is too short: ${file}`);
  adminKey = stored;
  return { key: adminKey, file };
}

async function validKeyHashes() {
  const settings = await getSettings();
  const apiKeys = Array.isArray(settings.api_keys) ? settings.api_keys : [];
  return [loadAdminKey().key, ...apiKeys.map(k => k && k.key).filter(k => typeof k === "string" && k)].map(sha256);
}

const matches = (hashes, hash) => hashes.some(h => crypto.timingSafeEqual(h, hash));

function readCookie(req, name) {
  for (const part of String(req.headers.cookie || "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return null;
}

/** Cookies are sent automatically, so changes must come from our own pages. */
function isSameOrigin(req) {
  try {
    return new URL(req.headers.origin).host === req.headers.host;
  } catch {
    return false;
  }
}

function isPublic(req) {
  const p = req.path;
  if (p === "/login") return true;
  if (!SAFE_METHODS.has(req.method)) return false;
  return p === "/llms.txt" || p === "/api" || p === "/api/" || p.startsWith("/static/");
}

function deny(req, res, status, message) {
  const browsing = status === 401 && req.method === "GET" && req.query.format !== "json"
    && String(req.headers.accept || "").includes("text/html") && !req.headers["x-requested-with"];
  if (browsing) return res.redirect("/login");
  return res.status(status).json({ error: message });
}

async function requireAuth(req, res, next) {
  try {
    if (isOpen() || isPublic(req)) return next();

    const apiKey = req.headers["x-api-key"];
    if (apiKey) {
      if (matches(await validKeyHashes(), sha256(apiKey))) return next();
      return deny(req, res, 401, "Unauthorized: Invalid API key");
    }

    const token = readCookie(req, SESSION_COOKIE);
    const session = token && sessions.get(token);
    if (session) {
      // Re-check the key so that revoking it ends the session
      if (session.expires > Date.now() && matches(await validKeyHashes(), session.keyHash)) {
        if (!SAFE_METHODS.has(req.method) && !isSameOrigin(req)) {
          return deny(req, res, 403, "Forbidden: cross-origin request");
        }
        return next();
      }
      sessions.delete(token);
    }
    return deny(req, res, 401, "Unauthorized: API key required");
  } catch (err) {
    console.error("Auth error:", err.message);
    return res.status(503).json({ error: "Authentication unavailable" });
  }
}

function cookie(req, value, maxAgeSeconds) {
  const https = req.secure || req.headers["x-forwarded-proto"] === "https";
  return `${SESSION_COOKIE}=${value}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAgeSeconds}${https ? "; Secure" : ""}`;
}

/** Returns a session cookie for a valid key, or null. */
async function createSession(req, key) {
  const keyHash = sha256(key || "");
  if (!key || !matches(await validKeyHashes(), keyHash)) return null;
  for (const [token, s] of sessions) if (s.expires <= Date.now()) sessions.delete(token);
  const token = crypto.randomBytes(32).toString("hex");
  sessions.set(token, { keyHash, expires: Date.now() + SESSION_TTL_MS });
  return cookie(req, token, SESSION_TTL_MS / 1000);
}

function endSession(req) {
  sessions.delete(readCookie(req, SESSION_COOKIE));
  return cookie(req, "", 0);
}

module.exports = { requireAuth, createSession, endSession, loadAdminKey, isOpen };
