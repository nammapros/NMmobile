import { Buffer } from "node:buffer";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const upstream = "https://nammapros-api-production-177323361322.asia-southeast1.run.app";
const previewApi = "http://127.0.0.1:8082";
const expoCli = fileURLToPath(new URL("../node_modules/expo/bin/cli", import.meta.url));

const proxy = createServer(async (request, response) => {
  const origin = request.headers.origin;
  const cors = /^http:\/\/(localhost|127\.0\.0\.1):8081$/.test(origin ?? "")
    ? { "Access-Control-Allow-Origin": origin, Vary: "Origin" }
    : {};

  if (request.method === "OPTIONS") {
    response.writeHead(204, {
      ...cors,
      "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
      "Access-Control-Allow-Headers": "Authorization, Content-Type, X-NMPRO-Client, X-CSRFToken",
    });
    response.end();
    return;
  }

  if (!request.url?.startsWith("/api/v1/")) {
    response.writeHead(404, cors);
    response.end();
    return;
  }

  try {
    const headers = new Headers();
    for (const name of ["authorization", "content-type", "x-nmpro-client", "x-csrftoken", "cookie"]) {
      if (request.headers[name]) headers.set(name, request.headers[name]);
    }
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    const result = await fetch(new URL(request.url, upstream), {
      method: request.method,
      headers,
      body: chunks.length ? Buffer.concat(chunks) : undefined,
    });
    response.writeHead(result.status, {
      ...cors,
      "Content-Type": result.headers.get("content-type") ?? "application/json",
      "Cache-Control": "no-store",
    });
    response.end(Buffer.from(await result.arrayBuffer()));
  } catch {
    response.writeHead(502, { ...cors, "Content-Type": "application/json" });
    response.end(JSON.stringify({ detail: "Preview API is unavailable." }));
  }
});

proxy.listen(8082, "127.0.0.1", () => {
  console.log(`Local preview API: ${previewApi}`);
  const expo = spawn(process.execPath, [expoCli, "start", "--web", "--host", "localhost", "--port", "8081"], {
    stdio: "inherit",
    env: { ...process.env, EXPO_PUBLIC_API_BASE_URL: previewApi },
  });
  expo.on("exit", (code) => {
    proxy.close();
    process.exitCode = code ?? 0;
  });
});
