import { importPKCS8, jwtVerify, SignJWT } from "npm:jose@6.1.3";

const origin = "https://minwon310197.github.io";
const apiRoot = "https://www.googleapis.com/drive/v3/files";
const issuer = "wedding-remote-drive";
const idPattern = /^[a-zA-Z0-9_-]{8,160}$/;
const types: Record<string, "image" | "video"> = {
  "image/jpeg": "image", "image/png": "image", "image/webp": "image", "image/gif": "image",
  "image/heic": "image", "image/heif": "image",
  "video/mp4": "video", "video/webm": "video",
};
const listFields = "id,name,mimeType,size,modifiedTime,parents,trashed,capabilities(canDownload),videoMediaMetadata(durationMillis)";
const fields = listFields + ",thumbnailLink,resourceKey";
const folderType = "application/vnd.google-apps.folder";
const headers = {
  "Access-Control-Allow-Origin": origin,
  "Access-Control-Allow-Headers": "apikey, authorization, content-type, range",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
  "Access-Control-Expose-Headers": "Content-Length, Content-Range, Accept-Ranges",
  "Cache-Control": "private, no-store",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
};
class Failure extends Error {
  constructor(public status: number, message: string) { super(message); }
}
type FileInfo = {
  id: string; name: string; mimeType: string; size?: string; modifiedTime?: string; parents?: string[]; trashed?: boolean; thumbnailLink?: string; resourceKey?: string;
  capabilities?: { canDownload?: boolean }; videoMediaMetadata?: { durationMillis?: string };
};
type Config = { folder: string; email: string; privateKey: string; ticket: Uint8Array };
let tokenCache: { value: string; expires: number; email: string } | undefined;
let tokenPending: Promise<string> | undefined;

function config(): Config {
  const folder = Deno.env.get("WEDDING_DRIVE_FOLDER_ID") || "";
  const ticket = Deno.env.get("WEDDING_DRIVE_TICKET_SECRET") || "";
  const raw = Deno.env.get("WEDDING_DRIVE_SERVICE_ACCOUNT");
  if (!idPattern.test(folder) || ticket.length < 32 || !raw)
    throw new Failure(503, "Google Drive chưa được kết nối.");
  const data = JSON.parse(raw.startsWith("base64:")
    ? new TextDecoder().decode(Uint8Array.from(atob(raw.slice(7)), c => c.charCodeAt(0)))
    : raw);
  if (data.type !== "service_account" || !data.client_email?.endsWith(".iam.gserviceaccount.com") || typeof data.private_key !== "string")
    throw new Failure(503, "Thông tin kết nối Google Drive không hợp lệ.");
  return { folder, email: data.client_email, privateKey: data.private_key, ticket: new TextEncoder().encode(ticket) };
}

async function driveToken(cfg: Config): Promise<string> {
  if (tokenCache && tokenCache.expires > Date.now() && tokenCache.email === cfg.email) return tokenCache.value;
  if (!tokenPending) tokenPending = (async () => {
    const tokenUrl = "https://oauth2.googleapis.com/token";
    const key = await importPKCS8(cfg.privateKey, "RS256");
    const assertion = await new SignJWT({ scope: "https://www.googleapis.com/auth/drive.readonly" })
      .setProtectedHeader({ alg: "RS256" }).setIssuer(cfg.email).setAudience(tokenUrl)
      .setIssuedAt().setExpirationTime("5m").sign(key);
    const receipt = await fetch(tokenUrl, {
      method: "POST",
      body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }),
    });
    if (!receipt.ok) throw new Failure(502, "Không xác thực được tài khoản dịch vụ Google.");
    const result = await receipt.json();
    if (!result.access_token) throw new Failure(502, "Google chưa cấp quyền đọc tệp.");
    tokenCache = {
      value: result.access_token, email: cfg.email, expires: Date.now() + Math.max(0, Number(result.expires_in) - 60) * 1000,
    };
    return tokenCache.value;
  })().finally(() => { tokenPending = undefined; });
  return tokenPending;
}

async function getDrive(cfg: Config, url: string, range?: string) {
  const result = await fetch(url, {
    headers: { Authorization: "Bearer " + await driveToken(cfg), ...(range ? { Range: range } : {}) },
  });
  if (!result.ok && result.status !== 416) throw new Failure(result.status === 404 ? 404 : 502,
    "Không đọc được tệp hoặc thư mục Google Drive. Kiểm tra quyền Người xem.");
  return result;
}

// Google makes a small picture of each photo and film, so lists do not have to read the original.
async function thumbnail(cfg: Config, id: string, size: number) {
  const link = (await metadata(cfg, id, "thumbnailLink")).thumbnailLink;
  const url = link && URL.canParse(link) ? new URL(link) : null;
  if (url?.protocol !== "https:" || !url.hostname.endsWith(".googleusercontent.com")) return null;
  url.pathname = url.pathname.replace(/=s\d+$/, "=s" + size);
  const result = await fetch(url, { headers: { Authorization: "Bearer " + await driveToken(cfg) } });
  return result.ok && result.headers.get("Content-Type")?.startsWith("image/") ? result : null;
}

async function pathFor(id: string) {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(id)));
  const hex = Array.from(digest.subarray(0, 16), b => b.toString(16).padStart(2, "0")).join("");
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join("-") + ".drive";
}

function allowedFile(file: FileInfo, folder: string) {
  return idPattern.test(file.id) && Object.hasOwn(types, file.mimeType) &&
    file.parents?.includes(folder) && !file.trashed && file.capabilities?.canDownload === true;
}

async function metadata(cfg: Config, id: string, projection = fields): Promise<FileInfo> {
  return (await getDrive(cfg, apiRoot + "/" + id + "?fields=" + encodeURIComponent(projection))).json();
}

// Follow the selected folder's parent chain back to the configured root.
async function withinRoot(cfg: Config, start: string) {
  let id = start;
  const seen = new Set<string>();
  while (idPattern.test(id) && seen.size < 20 && !seen.has(id)) {
    if (id === cfg.folder) return true;
    seen.add(id);
    const folder = await metadata(cfg, id, "mimeType,parents,trashed");
    if (folder.trashed || folder.mimeType !== folderType || folder.parents?.length !== 1) return false;
    id = folder.parents[0];
  }
  return false;
}

async function access(req: Request, operation: string, path: string | null, secret: unknown) {
  const apikey = req.headers.get("apikey");
  if (!apikey) return false;
  const authorization = req.headers.get("authorization");
  const response = await fetch(Deno.env.get("SUPABASE_URL") + "/rest/v1/rpc/wedding_remote_drive_access", {
    method: "POST",
    headers: { apikey, "Content-Type": "application/json", ...(authorization ? { authorization } : {}) },
    body: JSON.stringify({
      operation, asset_path: path, device_secret: typeof secret === "string" && /^[a-f0-9]{64}$/.test(secret) ? secret : null,
    }),
  });
  if ([401, 403].includes(response.status)) return false;
  if (!response.ok) throw new Failure(502, "Không xác minh được quyền trình chiếu.");
  return await response.json() === true;
}

Deno.serve(async req => {
  const respond = (data: unknown, status = 200) => Response.json(data, { status, headers });
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
  try {
    if (req.method === "GET") {
      const cfg = config();
      const ticket = new URL(req.url).searchParams.get("media");
      if (!ticket || ticket.length > 2048) return respond({ error: "Thiếu quyền phát video." }, 403);
      const decoded = await jwtVerify(ticket, cfg.ticket, { issuer, algorithms: ["HS256"] }).catch(() => null);
      const id = decoded?.payload.sub;
      const mime = decoded?.payload.mime;
      if (!id || !idPattern.test(id) || decoded?.payload.folder !== cfg.folder ||
          typeof mime !== "string" || !Object.hasOwn(types, mime))
        return respond({ error: "Liên kết phát đã hết hạn hoặc không hợp lệ." }, 403);
      // Use Drive's web rendition for HEIC even on receivers without a native decoder.
      if (decoded?.payload.thumb || mime === "image/heic" || mime === "image/heif") {
        const size = decoded.payload.picker ? 240 : decoded.payload.thumb ? 480 : 2560;
        const picture = await thumbnail(cfg, id, size);
        if (!picture) return respond({ error: "Chưa có hình xem trước." }, 404);
        return new Response(picture.body, { headers: {
          ...headers, "Content-Type": picture.headers.get("Content-Type")!, "Cache-Control": "private, max-age=3600",
        } });
      }
      const range = req.headers.get("range") || undefined;
      if (range && !/^bytes=(?:\d{1,15}-\d{0,15}|-\d{1,15})$/.test(range))
        return respond({ error: "Khoảng đọc tệp không hợp lệ." }, 416);
      const stream = await getDrive(cfg, apiRoot + "/" + id + "?alt=media", range);
      const out = new Headers(headers);
      out.set("Content-Type", mime);
      for (const name of ["Content-Length", "Content-Range", "Accept-Ranges"]) {
        const value = stream.headers.get(name);
        if (value) out.set(name, value);
      }
      return new Response(stream.status === 416 ? null : stream.body, { status: stream.status, headers: out });
    }
    if (req.method !== "POST") return respond({ error: "Yêu cầu không hợp lệ." }, 405);
    const { action, id, secret, page, size, folder: requestedFolder } = await req.json();
    if (action === "list") {
      if (!(await access(req, "browse", null, null))) return respond({ error: "Cần quyền quản trị." }, 403);
      const cfg = config();
      const folder = requestedFolder ?? cfg.folder;
      if (typeof folder !== "string" || !(await withinRoot(cfg, folder)))
        return respond({ error: "Thư mục không nằm trong kho trình chiếu." }, 403);
      const supported = [folderType, ...Object.keys(types)].map(type => "mimeType = '" + type + "'").join(" or ");
      const parameters = new URLSearchParams({
        q: "'" + folder + "' in parents and trashed = false and (" + supported + ")",
        fields: "nextPageToken,files(" + listFields + ")", pageSize: "100", orderBy: "folder,name",
      });
      if (typeof page === "string" && page.length < 2048) parameters.set("pageToken", page);
      const data = await (await getDrive(cfg, apiRoot + "?" + parameters)).json();
      const files: FileInfo[] = data.files || [];
      // A picker ticket only reaches the thumbnail branch, never the original file.
      // Keep these transient capabilities out of assets saved to the shared library.
      const previews: Record<string, string> = {};
      const assets = await Promise.all(files.filter(file => allowedFile(file, folder)).map(async file => {
        const path = await pathFor(file.id);
        previews[path] = await new SignJWT({ folder: cfg.folder, mime: file.mimeType, thumb: true, picker: true })
          .setProtectedHeader({ alg: "HS256" }).setIssuer(issuer).setSubject(file.id)
          .setIssuedAt().setExpirationTime("10m").sign(cfg.ticket);
        return {
          id: path, path, driveId: file.id, modifiedTime: file.modifiedTime, name: file.name, url: "", favorite: false, type: types[file.mimeType],
          size: Number(file.size) || 0, duration: (Number(file.videoMediaMetadata?.durationMillis) || 0) / 1000,
        };
      }));
      const folders = files.filter(file => idPattern.test(file.id) && file.mimeType === folderType &&
        file.parents?.includes(folder) && !file.trashed).map(({id,name}) => ({id,name}));
      return respond({ assets, folders, previews, page: data.nextPageToken || null });
    }
    if (action !== "play" || typeof id !== "string" || !idPattern.test(id))
      return respond({ error: "Tệp Drive không hợp lệ." }, 400);
    if (!(await access(req, "play", await pathFor(id), secret))) return respond({ error: "Bạn chưa được cấp quyền phát tệp này." }, 403);
    const cfg = config();
    const file = await metadata(cfg, id);
    const parent = file.parents?.[0];
    if (!parent || file.parents?.length !== 1 || !allowedFile(file, parent) || !(await withinRoot(cfg, parent)))
      return respond({ error: "Tệp đã rời thư mục trình chiếu hoặc bị hạn chế tải." }, 404);
    const rendered = file.mimeType === "image/heic" || file.mimeType === "image/heif";
    if (rendered && !file.thumbnailLink)
      return respond({ error: "Drive chưa tạo bản xem trước cho ảnh HEIC. Hãy thử lại sau." }, 409);
    const thumb = Boolean(size && file.thumbnailLink);
    // The browser keeps reading a long film while it plays, so the ticket has to outlive it.
    const minutes = 15 + Math.ceil(Math.min(Number(file.videoMediaMetadata?.durationMillis) || 0, 6 * 3600000) / 60000) * 2;
    const ticket = await new SignJWT({ folder: cfg.folder, mime: file.mimeType, ...(thumb ? { thumb } : {}) })
      .setProtectedHeader({ alg: "HS256" }).setIssuer(issuer).setSubject(id).setIssuedAt().setExpirationTime(minutes + "m").sign(cfg.ticket);
    // Only approved video requests get the referrer-restricted browser key.
    // This is a client credential, never the service account's access token.
    const publicDrive = !size && types[file.mimeType] === "video" ? {
      browserKey: Deno.env.get("WEDDING_DRIVE_BROWSER_KEY"), resourceKey: file.resourceKey,
    } : {};
    return respond({ ticket, thumb, rendered, ...publicDrive });
  } catch (err) {
    if (err instanceof Failure) return respond({ error: err.message }, err.status);
    return respond({ error: "Không đọc được nội dung Google Drive." }, 502);
  }
});
