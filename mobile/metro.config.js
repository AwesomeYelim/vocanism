// PC 브라우저에서 앱을 열 때(expo start → w) 필요한 개발 서버 설정입니다. iPhone 앱에는 영향이 없습니다.
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);

// 브라우저용 SQLite(expo-sqlite)는 WebAssembly 파일을 씁니다
if (!config.resolver.assetExts.includes("wasm")) {
  config.resolver.assetExts.push("wasm");
}

// 브라우저는 CORS 로 Notion·웹 API 를 직접 못 불러서 여기서 대신 불러 줍니다.
// /notion-api/* → Notion, /web-api/* → 배포된 웹(vocanism.vercel.app/api).
// User-Agent 가 정확히 "node" 면 Notion 이 403 을 줘서 따로 적습니다
const RELAYS = {
  "/notion-api/": "https://www.notion.so/api/v3/",
  "/web-api/": "https://vocanism.vercel.app/api/",
};

async function relay(req, res, prefix) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  try {
    const upstream = await fetch(
      RELAYS[prefix] + req.url.slice(prefix.length),
      {
        method: req.method,
        headers: {
          "Content-Type": "application/json",
          "User-Agent": "vocanism-dev",
        },
        body: req.method === "GET" ? undefined : Buffer.concat(chunks),
      },
    );
    res.statusCode = upstream.status;
    res.setHeader(
      "Content-Type",
      upstream.headers.get("content-type") ?? "application/json",
    );
    res.end(Buffer.from(await upstream.arrayBuffer()));
  } catch (error) {
    res.statusCode = 502;
    res.end(String(error));
  }
}

const enhanceMiddleware = config.server.enhanceMiddleware;
config.server.enhanceMiddleware = (middleware, metroServer) => {
  const enhanced = enhanceMiddleware
    ? enhanceMiddleware(middleware, metroServer)
    : middleware;
  return (req, res, next) => {
    // 브라우저 SQLite 가 SharedArrayBuffer 를 쓰려면 이 두 헤더가 있어야 합니다
    res.setHeader("Cross-Origin-Embedder-Policy", "credentialless");
    res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
    const prefix = Object.keys(RELAYS).find((p) => req.url.startsWith(p));
    if (prefix) return relay(req, res, prefix);
    return enhanced(req, res, next);
  };
};

module.exports = config;
