import cors from "cors";
import express from "express";
import { rateLimit } from "express-rate-limit";
import helmet from "helmet";
import { HttpError } from "./lib/errors.js";
import { errorHandler } from "./middleware/errors.js";
import { authRoutes } from "./routes/auth.routes.js";
import { postsRoutes } from "./routes/posts.routes.js";
import { createAuthService } from "./services/auth.service.js";
import { createPostsService } from "./services/posts.service.js";

function limiter(windowMs, limit, options = {}) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { message: "Too many requests. Please try again later." },
    ...options,
  });
}

export function createApp(config, db) {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", config.trustProxyHops);
  app.use(helmet());
  app.use((_req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });
  app.use((req, _res, next) => {
    if (req.get("origin") && req.get("origin") !== config.frontendOrigin) {
      return next(new HttpError(403, "This origin is not allowed."));
    }
    next();
  });
  app.use(
    cors({
      origin: config.frontendOrigin,
      methods: ["GET", "HEAD", "POST", "PUT", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization"],
      maxAge: 600,
    }),
  );

  app.get("/api/health", (_req, res) => res.json({ status: "ok" }));
  app.use("/api", limiter(60_000, 180));
  app.use(express.json({ limit: "16kb" }));

  const auth = createAuthService(db.users);
  const posts = createPostsService(db.posts);
  app.use("/api/auth", authRoutes(auth, limiter(15 * 60_000, 20)));
  app.use(
    "/api/posts",
    postsRoutes(
      posts,
      auth,
      limiter(60_000, 40, { keyGenerator: (req) => req.user.id }),
    ),
  );
  app.use((_req, _res, next) =>
    next(new HttpError(404, "Endpoint not found.")),
  );
  app.use(errorHandler);
  return app;
}
