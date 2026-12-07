const express = require("express");
const crypto = require("crypto");
const { S3Client, PutObjectCommand, DeleteObjectCommand } = require("@aws-sdk/client-s3");
const { getSignedUrl } = require("@aws-sdk/s3-request-presigner");

const app = express();
app.use(express.json({ limit: "1mb" }));

const TYPES = {
  "image/jpeg": "jpg", "image/png": "png", "image/gif": "gif", "image/webp": "webp",
  "video/mp4": "mp4", "video/webm": "webm", "video/quicktime": "mov"
};

function config() {
  const keys = ["R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET",
    "R2_PUBLIC_BASE_URL", "ADMIN_PASSWORD", "SESSION_SECRET"];
  const missing = keys.filter(k => !process.env[k]);
  if (missing.length) throw new Error("Missing environment variables: " + missing.join(", "));
  if (process.env.ADMIN_PASSWORD.length < 16 || process.env.SESSION_SECRET.length < 32)
    throw new Error("ADMIN_PASSWORD must be 16+ chars and SESSION_SECRET 32+ chars.");
}
function r2() {
  config();
  return new S3Client({
    region: "auto",
    endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId: process.env.R2_ACCESS_KEY_ID, secretAccessKey: process.env.R2_SECRET_ACCESS_KEY }
  });
}
function sign(payload) {
  return crypto.createHmac("sha256", process.env.SESSION_SECRET).update(payload).digest("hex");
}
function makeSession() {
  const payload = Buffer.from(JSON.stringify({ exp: Date.now() + 12 * 60 * 60 * 1000 })).toString("base64url");
  return payload + "." + sign(payload);
}
function admin(req, res, next) {
  try {
    config();
    const cookie = String(req.headers.cookie || "").match(/(?:^|;\s*)sp_admin=([^;]+)/);
    if (!cookie) return res.status(401).json({ error: "Admin login required." });
    const parts = decodeURIComponent(cookie[1]).split(".");
    if (parts.length !== 2) return res.status(401).json({ error: "Invalid session." });
    const expected = Buffer.from(sign(parts[0]));
    const supplied = Buffer.from(parts[1]);
    if (expected.length !== supplied.length || !crypto.timingSafeEqual(expected, supplied))
      return res.status(401).json({ error: "Invalid session." });
    const data = JSON.parse(Buffer.from(parts[0], "base64url").toString());
    if (data.exp <= Date.now()) return res.status(401).json({ error: "Session expired." });
    next();
  } catch (e) { res.status(500).json({ error: "Server configuration error." }); }
}

const css = `
*{box-sizing:border-box}body{margin:0;background:radial-gradient(ellipse at 50% -15%,#391017,transparent 48%),#080808;color:#f7f7f7;font:16px system-ui,sans-serif;min-height:100vh}
.shell{width:min(920px,91%);margin:auto}.narrow{width:min(700px,92%)}header{height:88px;border-bottom:1px solid #292929;display:flex;align-items:center;justify-content:space-between}
.brand{display:flex;align-items:center;gap:12px;color:white;text-decoration:none;font-weight:850;font-size:19px}.logo{height:43px;width:43px;border:1px solid #f1263c;border-radius:13px;display:grid;place-items:center;color:#f1263c}
.brand small{display:block;color:#888;font-size:9px;letter-spacing:2px;margin-top:3px}.red,.tag{color:#f1263c}.admin,.secondary{border:1px solid #383838;border-radius:9px;padding:10px 13px;color:#ddd;text-decoration:none;font-size:11px;font-weight:800}
.hero{text-align:center;padding:95px 10px 70px}.tag{font-size:10px;font-weight:850;letter-spacing:2.5px}h1{font-size:clamp(43px,8vw,76px);line-height:.98;letter-spacing:-4px;margin:22px 0}
.hero p,.muted{color:#999;line-height:1.7}.sample{display:inline-block;margin-top:20px;padding:13px 18px;border:1px solid #3c2226;background:#160d0f;border-radius:10px;color:#ccc;font-size:13px}.sample b{color:#f1263c}
.features{display:grid;grid-template-columns:repeat(3,1fr);gap:13px}.features article{border:1px solid #292929;background:#111;padding:23px;border-radius:14px}.features article>b{color:#f1263c;font-size:11px}.features h3{margin:17px 0 5px}.features p{font-size:12px;color:#999;margin:0}
footer{text-align:center;color:#666;font-size:11px;padding:55px 0 25px}.dash{margin:65px auto 0;padding:30px;border:1px solid #292929;border-radius:17px;background:linear-gradient(145deg,#171717,#0d0d0d)}
.dash h1{font-size:40px;letter-spacing:-2px;margin:12px 0 24px}label{display:block;color:#bbb;font-size:12px;margin:18px 0 8px}input{width:100%;padding:14px;border-radius:9px;border:1px solid #333;background:#080808;color:#fff;font:inherit}
.primary,.danger{display:inline-flex;justify-content:center;align-items:center;padding:13px 17px;border:0;border-radius:9px;background:#f1263c;color:#fff;font-weight:800;cursor:pointer;text-decoration:none;font-size:13px}.dash form>.primary{width:100%;margin-top:14px}
.drop{display:flex;flex-direction:column;gap:9px;align-items:center;justify-content:center;min-height:135px;border:1px dashed #555;border-radius:12px;cursor:pointer;text-align:center}.drop input{width:auto;max-width:100%;border:0;padding:0}.drop small{color:#888;font-size:11px}
.result{margin-top:24px;padding:17px;border:1px solid #292929;border-radius:12px}.result input{margin:12px 0}.buttons{display:flex;flex-wrap:wrap;gap:8px}.buttons>*{flex:1}.danger{background:#5c1b24}.preview{margin-top:18px;text-align:center}.preview img,.preview video{max-width:100%;max-height:75vh;border-radius:9px}
.logout{margin-top:20px;border:0;background:none;color:#999;text-decoration:underline;cursor:pointer}.notice{color:#9dd8a5}.error{color:#ff7c89}[hidden]{display:none!important}
@media(max-width:600px){.hero{padding:70px 5px 55px}.features{grid-template-columns:1fr}.dash{padding:22px 17px}.buttons{flex-direction:column}}
`;

app.get("/", (req, res) => res.type("html").send(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#080808"><title>ShamrezPhotos</title><style>${css}</style></head><body><main class="shell"><header><a class="brand" href="/"><span class="logo">SP</span><span>Shamrez<span class="red">Photos</span><small>IMAGE & VIDEO HOSTING</small></span></a><a class="admin" href="/admin">ADMIN ↗</a></header><section class="hero"><div class="tag">YOUR PERSONAL MEDIA HOST</div><h1>Share moments.<br><span class="red">Your way.</span></h1><p>Fast direct links for images and videos, powered by Cloudflare R2.</p><div class="sample">Shamrezphotos.zone.in/<b>random.jpg</b></div></section><section class="features"><article><b>01</b><h3>Images</h3><p>JPG · PNG · GIF · WEBP</p></article><article><b>02</b><h3>Videos</h3><p>MP4 · WEBM · MOV</p></article><article><b>03</b><h3>Direct links</h3><p>Copy and share instantly</p></article></section><footer>© ShamrezPhotos</footer></main></body></html>`));

app.get("/admin", (req, res) => res.type("html").send(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Admin — ShamrezPhotos</title><style>${css}</style></head><body><main class="shell narrow"><header><a class="brand" href="/"><span class="logo">SP</span><span>Shamrez<span class="red">Photos</span><small>OWNER DASHBOARD</small></span></a><a class="admin" href="/">HOME ↗</a></header><section class="dash"><div id="loginBox"><div class="tag">SECURE ADMIN ACCESS</div><h1>Welcome back.</h1><form id="login"><label>Password</label><input id="password" type="password" required><button class="primary">Sign in</button></form></div><div id="panel" hidden><div class="tag">CONTROL CENTER</div><h1>Upload media.</h1><p class="muted">Images and videos · Maximum ${Number(process.env.MAX_FILE_MB||50)} MB</p><form id="upload"><label class="drop"><input id="file" type="file" accept="image/jpeg,image/png,image/gif,image/webp,video/mp4,video/webm,video/quicktime" required><strong>Choose photo or video</strong><small>JPG, PNG, GIF, WEBP, MP4, WEBM, MOV</small></label><button class="primary">Upload & create link</button></form><div id="result" class="result" hidden><div class="tag">YOUR DIRECT LINK</div><input id="url" readonly><div class="buttons"><button id="copy" class="primary" type="button">Copy link</button><a id="open" class="secondary" target="_blank" rel="noopener">View full screen ↗</a><button id="delete" class="danger" type="button">Delete</button></div><div id="preview" class="preview"></div></div><button id="logout" class="logout" type="button">Log out</button></div><p id="message"></p></section><footer>ShamrezPhotos</footer></main><script>
const $=id=>document.getElementById(id),msg=(s,b=false)=>{$("message").textContent=s;$("message").className=b?"error":"notice"};
async function api(url,opts={}){const r=await fetch(url,{credentials:"same-origin",...opts});const d=await r.json().catch(()=>({}));if(!r.ok)throw Error(d.error||"Request failed");return d}
$("login").onsubmit=async e=>{e.preventDefault();try{await api("/api/login",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({password:$("password").value})});$("loginBox").hidden=true;$("panel").hidden=false;msg("Signed in.")}catch(x){msg(x.message,true)}};
$("upload").onsubmit=async e=>{e.preventDefault();const f=$("file").files[0];if(!f)return;try{msg("Preparing upload…");const s=await api("/api/sign-upload",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({contentType:f.type,size:f.size})});msg("Uploading to R2…");const r=await fetch(s.uploadUrl,{method:"PUT",headers:{"Content-Type":f.type},body:f});if(!r.ok)throw Error("Upload failed; check R2 CORS.");$("url").value=s.publicUrl;$("open").href=s.publicUrl;$("delete").dataset.key=s.key;$("preview").innerHTML="";const el=f.type.startsWith("video/")?document.createElement("video"):document.createElement("img");el.src=s.publicUrl;el.controls=f.type.startsWith("video/");el.playsInline=true;$("preview").appendChild(el);$("result").hidden=false;msg("Upload complete.")}catch(x){msg(x.message,true)}};
$("copy").onclick=async()=>{try{await navigator.clipboard.writeText($("url").value);msg("Link copied.")}catch{$("url").select();msg("Copy selected link.",true)}};
$("delete").onclick=async()=>{if(!confirm("Delete this file permanently?"))return;try{await api("/api/delete",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({key:$("delete").dataset.key})});$("result").hidden=true;msg("File deleted.")}catch(x){msg(x.message,true)}};
$("logout").onclick=async()=>{try{await api("/api/logout",{method:"POST"})}catch{}$("panel").hidden=true;$("loginBox").hidden=false;$("password").value="";msg("Logged out.")};
</script></body></html>`));

app.post("/api/login", (req, res) => {
  try {
    config();
    const password = String((req.body || {}).password || "");
    const expected = Buffer.from(process.env.ADMIN_PASSWORD);
    const supplied = Buffer.from(password);
    if (expected.length !== supplied.length || !crypto.timingSafeEqual(expected, supplied))
      return res.status(401).json({ error: "Incorrect password." });
    res.setHeader("Set-Cookie", `sp_admin=${makeSession()}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=43200`);
    return res.json({ ok: true });
  } catch (e) { return res.status(500).json({ error: "Server configuration error." }); }
});
app.post("/api/logout", (req, res) => {
  res.setHeader("Set-Cookie", "sp_admin=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0");
  res.json({ ok: true });
});
app.post("/api/sign-upload", admin, async (req, res) => {
  try {
    const { contentType, size } = req.body || {};
    const ext = TYPES[String(contentType || "").toLowerCase()];
    const max = Math.max(1, Number(process.env.MAX_FILE_MB || 50)) * 1024 * 1024;
    if (!ext) return res.status(415).json({ error: "Unsupported file type." });
    if (!Number.isFinite(Number(size)) || Number(size) < 1 || Number(size) > max)
      return res.status(413).json({ error: `File exceeds ${Math.floor(max / 1048576)} MB limit.` });
    const key = crypto.randomBytes(12).toString("hex") + "." + ext;
    const command = new PutObjectCommand({ Bucket: process.env.R2_BUCKET, Key: key, ContentType: contentType, CacheControl: "public, max-age=31536000, immutable" });
    const uploadUrl = await getSignedUrl(r2(), command, { expiresIn: 300 });
    const base = process.env.R2_PUBLIC_BASE_URL.replace(/\/+$/, "");
    res.json({ uploadUrl, key, publicUrl: `${base}/${key}` });
  } catch (e) { console.error(e); res.status(500).json({ error: "Could not prepare upload. Check R2 settings." }); }
});
app.post("/api/delete", admin, async (req, res) => {
  try {
    const key = String((req.body || {}).key || "");
    if (!/^[a-f0-9]{24}\.(jpg|png|gif|webp|mp4|webm|mov)$/.test(key))
      return res.status(400).json({ error: "Invalid file key." });
    await r2().send(new DeleteObjectCommand({ Bucket: process.env.R2_BUCKET, Key: key }));
    res.json({ ok: true });
  } catch (e) { console.error(e); res.status(500).json({ error: "Could not delete file." }); }
});

module.exports = app;
