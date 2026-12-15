import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { loadEnv, type Plugin } from "vite";
import { defineConfig } from "vitest/config";
import { resolveSiteUrl } from "./src/lib/siteUrl";

// Link-preview tags need absolute URLs, so fill them in at build time.
function siteUrlPlugin(): Plugin {
  return {
    name: "site-url",
    transformIndexHtml: (html) =>
      html.replaceAll("__SITE_URL__", resolveSiteUrl(process.env.VERCEL_PROJECT_PRODUCTION_URL)),
  };
}

function localApiPlugin(mode: string): Plugin {
  const env = loadEnv(mode, process.cwd(), "");
  const sessionDurationMs = 2 * 60 * 60 * 1000;
  const summary = {
    totalInviteGroups: 0,
    ceremonyInvited: 0,
    ceremonyAttending: 0,
    dinnerInvited: 0,
    dinnerAttending: 0,
    pendingResponses: 0,
    mealCounts: {
      "Option 1": 0,
      "Option 2": 0,
      Halal: 0,
      Vegetarian: 0
    }
  };

  const readJsonBody = async (req: import("node:http").IncomingMessage) => {
    const chunks: Buffer[] = [];
    for await (const chunk of req) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }

    const text = Buffer.concat(chunks).toString("utf8");
    return text ? JSON.parse(text) as Record<string, unknown> : {};
  };

  const sendJson = (res: import("node:http").ServerResponse, status: number, payload: unknown) => {
    res.statusCode = status;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify(payload));
  };

  const adminAuthorized = (req: import("node:http").IncomingMessage) => {
    const header = req.headers.authorization || "";
    const token = Array.isArray(header) ? header[0] : header;
    return token.startsWith("Bearer admin:");
  };

  return {
    name: "local-api",
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = req.url?.split("?")[0] || "";
        if (!url.startsWith("/api/")) {
          next();
          return;
        }

        try {
          if (url === "/api/auth/login" && req.method === "POST") {
            const body = await readJsonBody(req);
            const password = String(body.password || "");
            const expiresAt = Date.now() + sessionDurationMs;
            const tokenFor = (role: "admin") => `${role}:${expiresAt}:local-dev`;

            const adminPassword = env.ADMIN_PASSWORD || "admin";
            // Invite links never sign the admin in (matches api/auth/login.js).
            if (password === adminPassword && body.via !== "link") {
              sendJson(res, 200, {
                role: "admin",
                expiresAt,
                token: tokenFor("admin"),
                // Fictional placeholder so the local admin session is not treated as stale.
                dinnerEvent: {
                  id: "dinner",
                  label: "Evening Celebration",
                  title: "Demo Dinner",
                  date: "2027-06-19",
                  startTime: "6:30 PM",
                  endTime: "10:30 PM",
                  venueName: "Demo Banquet Hall",
                  address: "1 Example Street, Singapore 000000",
                  attire: "Demo attire",
                  description: "Demo details only.",
                  mapUrl: "https://maps.google.com/?q=Singapore",
                  mapEmbedUrl: "https://maps.google.com/maps?q=Singapore&output=embed"
                }
              });
              return;
            }

            // Guests sign in with demo invite passwords, which are checked client-side in demo mode.
            sendJson(res, 401, { error: "Invalid password." });
            return;
          }

          if (!adminAuthorized(req)) {
            sendJson(res, 401, { error: "Admin session required." });
            return;
          }

          if (url === "/api/admin/summary" && req.method === "GET") {
            sendJson(res, 200, { summary });
            return;
          }

          if (url === "/api/admin/invites" && req.method === "GET") {
            sendJson(res, 200, { rows: [] });
            return;
          }

          sendJson(res, 404, { error: "Local dev API route not implemented." });
        } catch (error) {
          sendJson(res, 500, { error: error instanceof Error ? error.message : "Local dev API error." });
        }
      });
    }
  };
}

export default defineConfig(({ mode }) => ({
  plugins: [localApiPlugin(mode), siteUrlPlugin(), react(), tailwindcss()],
  build: {
    rollupOptions: {
      // invite.html is the same app with the invite link preview; vercel.json serves it at /invite.
      input: {
        main: fileURLToPath(new URL("./index.html", import.meta.url)),
        invite: fileURLToPath(new URL("./invite.html", import.meta.url)),
      },
    },
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: "./src/test/setup.ts",
    include: ["src/**/*.{test,spec}.{ts,tsx}", "api/**/*.test.js"]
  }
}));
