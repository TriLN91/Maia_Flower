import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { resolve } from "node:path";
import { defineConfig, type Connect, type Plugin } from "vite";

// Gọi API qua proxy của Vite -> cùng origin, không cần CORS khi dev.
// Chạy trong Docker thì đặt API_PROXY_TARGET=http://api:8000.
const apiTarget = process.env.API_PROXY_TARGET ?? "http://localhost:8000";

/**
 * Hai trang: "/" là trang giới thiệu tĩnh (index.html), mọi đường dẫn khác là app React (app.html).
 * Vite chỉ tự fallback về index.html, nên đường dẫn của React Router (/mau-hoa, /gio-hang…)
 * được chuyển sang app.html ở cả dev lẫn preview — giống luật rewrite trên Render.
 */
function spaFallback(): Plugin {
  const rewrite: Connect.NextHandleFunction = (req, _res, next) => {
    const path = (req.url ?? "/").split("?")[0];
    const isFile = /\.[a-z0-9]+$/i.test(path);
    const isTooling = /^\/(@|src\/|node_modules\/|api\/|mock-gateway)/.test(path);
    if (path !== "/" && !isFile && !isTooling && req.headers.accept?.includes("text/html")) {
      req.url = "/app.html";
    }
    next();
  };
  return {
    name: "maia-spa-fallback",
    configureServer: (server) => void server.middlewares.use(rewrite),
    configurePreviewServer: (server) => void server.middlewares.use(rewrite),
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), spaFallback()],
  build: {
    rollupOptions: {
      input: {
        home: resolve(import.meta.dirname, "index.html"),
        app: resolve(import.meta.dirname, "app.html"),
      },
    },
  },
  server: {
    host: true,
    port: 5173,
    proxy: {
      "/api": apiTarget,
      "/mock-gateway": apiTarget,
    },
  },
});
