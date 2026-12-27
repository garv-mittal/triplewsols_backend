import { Router } from "express";
import { authController } from "../controllers/auth.controller.js";
import { authenticate } from "../middleware/auth.js";

export function authRoutes(auth, authLimiter) {
  const router = Router();
  const controller = authController(auth);
  router.post("/signup", authLimiter, controller.signup);
  router.post("/login", authLimiter, controller.login);
  router.get("/me", authenticate(auth), controller.current);
  router.post("/logout", authenticate(auth), controller.logout);
  return router;
}
