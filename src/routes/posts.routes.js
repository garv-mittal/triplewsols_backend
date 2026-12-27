import { Router } from "express";
import { postsController } from "../controllers/posts.controller.js";
import { authenticate } from "../middleware/auth.js";
import { uploadPost } from "../middleware/upload.js";

export function postsRoutes(posts, auth, writeLimiter) {
  const router = Router();
  const controller = postsController(posts);
  const signedIn = authenticate(auth);

  router.get("/", authenticate(auth, { optional: true }), controller.list);
  router.post("/", signedIn, writeLimiter, uploadPost, controller.create);
  router.get("/:id/image", controller.image);
  router.get("/:id/comments", controller.comments);
  router.post("/:id/comments", signedIn, writeLimiter, controller.comment);
  router.put("/:id/like", signedIn, writeLimiter, controller.like);
  router.delete("/:id/like", signedIn, writeLimiter, controller.like);
  return router;
}
