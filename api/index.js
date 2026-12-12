// Vercel serverless entry. The whole Express/tRPC server is pre-bundled into
// _bundle.cjs by `npm run build:vercel`. vercel.json rewrites every request to
// this function and passes the original path in __p, so the app sees the real
// URL (/api/health, /api/trpc/<router>.<procedure>, ...).
const { createApp } = require("./_bundle.cjs");

const app = createApp();

module.exports = (req, res) => {
  try {
    const url = new URL(req.url, "http://localhost");
    const original = url.searchParams.get("__p");
    if (original !== null) {
      url.searchParams.delete("__p");
      const query = url.searchParams.toString();
      req.url = "/" + original.replace(/^\/+/, "") + (query ? `?${query}` : "");
    }
  } catch {
    // Fall through with the request URL untouched.
  }
  return app(req, res);
};
