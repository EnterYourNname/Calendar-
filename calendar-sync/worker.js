const HOLIDAYS = new Set([
  "01-01", "01-06", "03-26", "03-29", "05-01", "05-06",
  "05-17", "05-27", "10-03", "11-01", "12-25", "12-26"
]);
const START_MARKER = "<!-- calendar-sync:start -->";
const END_MARKER = "<!-- calendar-sync:end -->";
const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"
];

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin");
    const headers = corsHeaders(env, origin);

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers });
    }
    if (url.pathname === "/health" && request.method === "GET") {
      return json({ ok: true }, 200, headers);
    }
    if (url.pathname === "/auth/start" && request.method === "GET") {
      return startAuth(env, url);
    }
    if (url.pathname === "/auth/callback" && request.method === "GET") {
      return finishAuth(request, env, url);
    }
    if (url.pathname === "/save" && request.method === "POST") {
      if (origin !== env.SITE_ORIGIN) return json({ error: "Origin is not allowed." }, 403, headers);
      return saveCalendar(request, env, headers);
    }
    return json({ error: "Not found." }, 404, headers);
  }
};

function corsHeaders(env, origin) {
  const headers = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    "Vary": "Origin",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Access-Control-Max-Age": "600"
  });
  if (origin && origin === env.SITE_ORIGIN) headers.set("Access-Control-Allow-Origin", env.SITE_ORIGIN);
  return headers;
}

function json(value, status, headers) {
  return new Response(JSON.stringify(value), { status, headers });
}

function cookieValue(request, name) {
  const cookie = request.headers.get("Cookie") || "";
  const entry = cookie.split(";").map(item => item.trim()).find(item => item.startsWith(name + "="));
  return entry ? decodeURIComponent(entry.slice(name.length + 1)) : "";
}

function randomToken(size = 32) {
  const bytes = crypto.getRandomValues(new Uint8Array(size));
  return base64UrlEncode(bytes);
}

function startAuth(env, url) {
  if (!env.GITHUB_CLIENT_ID) return json({ error: "GitHub App OAuth is not configured." }, 503, corsHeaders(env, ""));
  const state = randomToken(32);
  const callbackUrl = url.origin + "/auth/callback";
  const authorize = new URL("https://github.com/login/oauth/authorize");
  authorize.searchParams.set("client_id", env.GITHUB_CLIENT_ID);
  authorize.searchParams.set("redirect_uri", callbackUrl);
  authorize.searchParams.set("state", state);
  authorize.searchParams.set("allow_signup", "false");
  return new Response(null, {
    status: 302,
    headers: {
      "Location": authorize.toString(),
      "Cache-Control": "no-store",
      "Set-Cookie": "calendar_oauth_state=" + encodeURIComponent(state) + "; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=600"
    }
  });
}

async function finishAuth(request, env, url) {
  const state = url.searchParams.get("state") || "";
  const savedState = cookieValue(request, "calendar_oauth_state");
  const clearState = "calendar_oauth_state=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0";
  if (!state || !savedState || state !== savedState) {
    return new Response("GitHub sign-in state did not match. Return to the calendar and try again.", {
      status: 400,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Set-Cookie": clearState, "Cache-Control": "no-store" }
    });
  }
  if (url.searchParams.has("error")) {
    return new Response("GitHub sign-in was cancelled. Return to the calendar and try again.", {
      status: 400,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Set-Cookie": clearState, "Cache-Control": "no-store" }
    });
  }

  const code = url.searchParams.get("code") || "";
  if (!code || !env.GITHUB_CLIENT_ID || !env.GITHUB_CLIENT_SECRET) {
    return new Response("GitHub App OAuth is not configured.", {
      status: 503,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Set-Cookie": clearState, "Cache-Control": "no-store" }
    });
  }

  const callbackUrl = url.origin + "/auth/callback";
  const exchange = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: { "Accept": "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({
      client_id: env.GITHUB_CLIENT_ID,
      client_secret: env.GITHUB_CLIENT_SECRET,
      code,
      redirect_uri: callbackUrl,
      state
    })
  });
  const auth = await exchange.json().catch(() => ({}));
  if (!exchange.ok || !auth.access_token) {
    return new Response("GitHub sign-in could not be completed.", {
      status: 502,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Set-Cookie": clearState, "Cache-Control": "no-store" }
    });
  }

  const userResponse = await fetch("https://api.github.com/user", {
    headers: githubHeaders(auth.access_token)
  });
  const user = await userResponse.json().catch(() => ({}));
  if (!userResponse.ok || String(user.login || "").toLowerCase() !== String(env.ALLOWED_GITHUB_USER || "").toLowerCase()) {
    return new Response("This GitHub account is not allowed to save the calendar.", {
      status: 403,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Set-Cookie": clearState, "Cache-Control": "no-store" }
    });
  }

  try {
    const installationToken = await createInstallationToken(env);
    const expiresAt = Date.parse(installationToken.expires_at);
    const session = await sealSession({
      token: installationToken.token,
      expiresAt: Number.isFinite(expiresAt) ? expiresAt : Date.now() + 55 * 60 * 1000
    }, env.SESSION_ENCRYPTION_KEY);
    const siteUrl = String(env.SITE_URL || "").replace(/\/$/, "");
    if (!siteUrl) throw new Error("SITE_URL is not configured.");
    return new Response(null, {
      status: 302,
      headers: {
        "Location": siteUrl + "/#calendar-sync=" + encodeURIComponent(session),
        "Set-Cookie": clearState,
        "Cache-Control": "no-store",
        "Referrer-Policy": "no-referrer"
      }
    });
  } catch {
    return new Response("GitHub App is not installed on the calendar repository or its permissions are incomplete.", {
      status: 503,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Set-Cookie": clearState, "Cache-Control": "no-store" }
    });
  }
}

async function createInstallationToken(env) {
  if (!env.GITHUB_APP_ID || !env.GITHUB_APP_PRIVATE_KEY) throw new Error("GitHub App is not configured.");
  const jwt = await createAppJwt(env.GITHUB_APP_ID, env.GITHUB_APP_PRIVATE_KEY);
  const owner = encodeURIComponent(env.GITHUB_OWNER);
  const repo = encodeURIComponent(env.GITHUB_REPO);
  const installResponse = await fetch("https://api.github.com/repos/" + owner + "/" + repo + "/installation", {
    headers: githubHeaders(jwt, "Bearer")
  });
  if (!installResponse.ok) throw new Error("App installation not found.");
  const installation = await installResponse.json();
  const tokenResponse = await fetch("https://api.github.com/app/installations/" + installation.id + "/access_tokens", {
    method: "POST",
    headers: { ...githubHeaders(jwt, "Bearer"), "Content-Type": "application/json" },
    body: JSON.stringify({
      repositories: [env.GITHUB_REPO],
      permissions: { contents: "write" }
    })
  });
  const token = await tokenResponse.json().catch(() => ({}));
  if (!tokenResponse.ok || !token.token) throw new Error("Could not create repository token.");
  return token;
}

async function createAppJwt(appId, pem) {
  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(new TextEncoder().encode(JSON.stringify({ alg: "RS256", typ: "JWT" })));
  const payload = base64UrlEncode(new TextEncoder().encode(JSON.stringify({ iat: now - 60, exp: now + 540, iss: String(appId) })));
  const unsigned = header + "." + payload;
  const keyBytes = pemToPkcs8(String(pem));
  const key = await crypto.subtle.importKey(
    "pkcs8",
    keyBytes,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(unsigned));
  return unsigned + "." + base64UrlEncode(new Uint8Array(signature));
}

function pemToPkcs8(pem) {
  const body = pem.replace(/-----BEGIN [^-]+-----|-----END [^-]+-----|\\s/g, "");
  const privateKey = base64Decode(body);
  if (pem.includes("BEGIN PRIVATE KEY")) return privateKey;
  if (!pem.includes("BEGIN RSA PRIVATE KEY")) throw new Error("Expected a GitHub App RSA private key.");
  const version = new Uint8Array([0x02, 0x01, 0x00]);
  const algorithm = new Uint8Array([0x30, 0x0d, 0x06, 0x09, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x01, 0x05, 0x00]);
  const octetString = concatBytes(new Uint8Array([0x04]), derLength(privateKey.length), privateKey);
  const sequence = concatBytes(version, algorithm, octetString);
  return concatBytes(new Uint8Array([0x30]), derLength(sequence.length), sequence);
}

function derLength(length) {
  if (length < 0x80) return new Uint8Array([length]);
  const bytes = [];
  let value = length;
  while (value > 0) {
    bytes.unshift(value & 0xff);
    value >>= 8;
  }
  return new Uint8Array([0x80 | bytes.length, ...bytes]);
}

function concatBytes(...parts) {
  const size = parts.reduce((total, part) => total + part.length, 0);
  const result = new Uint8Array(size);
  let offset = 0;
  for (const part of parts) {
    result.set(part, offset);
    offset += part.length;
  }
  return result;
}

function githubHeaders(token, scheme = "Bearer") {
  return {
    "Accept": "application/vnd.github+json",
    "Authorization": scheme + " " + token,
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "calendar-memory-sync"
  };
}

async function sealSession(session, secret) {
  const key = await importSessionKey(secret);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plaintext = new TextEncoder().encode(JSON.stringify(session));
  const encrypted = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, plaintext);
  return base64UrlEncode(iv) + "." + base64UrlEncode(new Uint8Array(encrypted));
}

async function openSession(value, secret) {
  try {
    const parts = String(value).split(".");
    if (parts.length !== 2) return null;
    const key = await importSessionKey(secret);
    const plaintext = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: base64UrlDecode(parts[0]) },
      key,
      base64UrlDecode(parts[1])
    );
    const session = JSON.parse(new TextDecoder().decode(plaintext));
    return session && session.expiresAt > Date.now() ? session : null;
  } catch {
    return null;
  }
}

async function importSessionKey(secret) {
  if (!secret) throw new Error("SESSION_ENCRYPTION_KEY is missing.");
  const raw = base64Decode(String(secret));
  if (raw.byteLength !== 32) throw new Error("SESSION_ENCRYPTION_KEY must decode to 32 bytes.");
  return crypto.subtle.importKey("raw", raw, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}

async function saveCalendar(request, env, headers) {
  const authorization = request.headers.get("Authorization") || "";
  const match = authorization.match(/^Bearer ([A-Za-z0-9._-]+)$/);
  if (!match) return json({ error: "Connect GitHub before saving." }, 401, headers);
  const session = await openSession(match[1], env.SESSION_ENCRYPTION_KEY);
  if (!session) return json({ error: "GitHub connection expired. Connect again." }, 401, headers);

  let snapshot;
  try {
    snapshot = await request.json();
  } catch {
    return json({ error: "Calendar data was not valid JSON." }, 400, headers);
  }
  const validation = validateSnapshot(snapshot);
  if (validation.error) return json({ error: validation.error }, 400, headers);

  try {
    const message = await updateMemoryFile(snapshot, validation, env, session.token);
    return json({ message }, 200, headers);
  } catch {
    return json({ error: "Could not commit the calendar memory file. Try again." }, 502, headers);
  }
}

function validateSnapshot(snapshot) {
  if (!snapshot || snapshot.year !== 2027 || !["wed", "sat"].includes(snapshot.patternStart)) {
    return { error: "Calendar year or starting rota is invalid." };
  }
  if (!snapshot.schedule || typeof snapshot.schedule !== "object" || Array.isArray(snapshot.schedule)) {
    return { error: "Calendar schedule is missing." };
  }
  const expected = new Set();
  for (let month = 1; month <= 12; month++) {
    const count = new Date(Date.UTC(2027, month, 0)).getUTCDate();
    for (let day = 1; day <= count; day++) expected.add(keyFor(month, day));
  }
  const keys = Object.keys(snapshot.schedule);
  if (keys.length !== expected.size || keys.some(key => !expected.has(key))) {
    return { error: "Calendar must contain every date in 2027." };
  }
  const validTypes = new Set(["work", "off", "holiday", "vacation"]);
  const vacationDates = [];
  let eligibleVacationDays = 0;
  for (const key of expected) {
    const type = snapshot.schedule[key];
    if (!validTypes.has(type)) return { error: "A calendar date has an invalid type." };
    if (type === "vacation") {
      if (!isEligibleDate(key, snapshot.patternStart)) {
        return { error: "Vacation cannot be saved on a holiday or rota day off." };
      }
      vacationDates.push(key);
      eligibleVacationDays++;
    }
  }
  const lockedDates = Array.isArray(snapshot.lockedDates) ? snapshot.lockedDates : [];
  if (lockedDates.some(key => typeof key !== "string" || !expected.has(key))) {
    return { error: "A locked date is invalid." };
  }
  return {
    vacationDates,
    lockedDates: [...new Set(lockedDates)].sort(),
    eligibleVacationDays
  };
}

function keyFor(month, day) {
  return String(month).padStart(2, "0") + "-" + String(day).padStart(2, "0");
}

function isEligibleDate(key, patternStart) {
  if (HOLIDAYS.has(key)) return false;
  const [month, day] = key.split("-").map(Number);
  const stamp = Date.UTC(2027, month - 1, day);
  const weekday = new Date(stamp).getUTCDay();
  const weekIndex = Math.floor((stamp - Date.UTC(2027, 0, 18)) / (7 * 86400000));
  const saturdayWorksThisWeek = (((weekIndex % 2 + 2) % 2 === 0) === (patternStart === "sat"));
  if (weekday === 0) return false;
  if (weekday === 3) return !saturdayWorksThisWeek;
  if (weekday === 6) return saturdayWorksThisWeek;
  return true;
}

async function updateMemoryFile(snapshot, validation, env, token) {
  const owner = encodeURIComponent(env.GITHUB_OWNER);
  const repo = encodeURIComponent(env.GITHUB_REPO);
  const path = "CALENDAR_MEMORY.md";
  const apiUrl = "https://api.github.com/repos/" + owner + "/" + repo + "/contents/" + path;
  for (let attempt = 0; attempt < 2; attempt++) {
    const currentResponse = await fetch(apiUrl + "?ref=" + encodeURIComponent(env.GITHUB_BRANCH || "main"), {
      headers: githubHeaders(token)
    });
    if (!currentResponse.ok) throw new Error("Could not read memory file.");
    const current = await currentResponse.json();
    const oldContent = decodeBase64Utf8(current.content || "");
    const newContent = renderMemory(oldContent, snapshot, validation);
    const updateResponse = await fetch(apiUrl, {
      method: "PUT",
      headers: { ...githubHeaders(token), "Content-Type": "application/json" },
      body: JSON.stringify({
        message: "Save calendar changes from the calendar page",
        content: encodeBase64Utf8(newContent),
        sha: current.sha,
        branch: env.GITHUB_BRANCH || "main"
      })
    });
    if (updateResponse.ok) return "Saved " + validation.eligibleVacationDays + " eligible vacation days to CALENDAR_MEMORY.md on " + (env.GITHUB_BRANCH || "main") + ".";
    if (updateResponse.status !== 409 && updateResponse.status !== 422) throw new Error("Could not write memory file.");
  }
  throw new Error("Memory file changed during save.");
}

function renderMemory(existing, snapshot, validation) {
  const now = new Date().toISOString().slice(0, 10);
  const grouped = new Map();
  for (const key of validation.vacationDates) {
    const [month, day] = key.split("-").map(Number);
    if (!grouped.has(month)) grouped.set(month, []);
    grouped.get(month).push(day);
  }
  const datesMarkdown = grouped.size
    ? [...grouped.entries()].map(([month, days]) => "| " + MONTHS[month - 1] + " | " + days.join(", ") + " |").join("\n")
    : "| — | None |";
  const backup = {
    year: 2027,
    patternStart: snapshot.patternStart,
    schedule: snapshot.schedule,
    lockedDates: validation.lockedDates
  };
  const block = [
    START_MARKER,
    "## Saved calendar snapshot",
    "",
    "- Updated: " + now,
    "- Starting rota: **" + (snapshot.patternStart === "wed" ? "Wednesday works, Saturday off" : "Saturday works, Wednesday off") + "**.",
    "- Eligible vacation days: **" + validation.eligibleVacationDays + "**.",
    "- Locked dates: " + (validation.lockedDates.length ? validation.lockedDates.join(", ") : "none") + ".",
    "",
    "### Vacation dates",
    "",
    "| Month | Dates |",
    "| --- | --- |",
    datesMarkdown,
    "",
    "### Full calendar backup",
    "",
    "<!-- JSON backup follows -->",
    JSON.stringify(backup, null, 2),
    END_MARKER
  ].join("\n");
  const updatedHeader = existing.replace(/^Updated: .*$/m, "Updated: " + now);
  const start = updatedHeader.indexOf(START_MARKER);
  const end = updatedHeader.indexOf(END_MARKER);
  if (start >= 0 && end > start) {
    return updatedHeader.slice(0, start) + block + updatedHeader.slice(end + END_MARKER.length);
  }
  return updatedHeader.trimEnd() + "\n\n" + block + "\n";
}

function base64Encode(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function base64Decode(value) {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

function base64UrlEncode(bytes) {
  return base64Encode(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function base64UrlDecode(value) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  return base64Decode(normalized + "=".repeat((4 - normalized.length % 4) % 4));
}

function encodeBase64Utf8(value) {
  return base64Encode(new TextEncoder().encode(value));
}

function decodeBase64Utf8(value) {
  return new TextDecoder().decode(base64Decode(value.replace(/\s/g, "")));
}
