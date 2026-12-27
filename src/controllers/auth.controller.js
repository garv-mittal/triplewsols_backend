import { credentials } from "../lib/validation.js";

export function authController(auth) {
  return {
    async signup(req, res) {
      await auth.signup(credentials(req.body, true));
      res
        .status(201)
        .json({ message: "Account created. You can now sign in." });
    },
    async login(req, res) {
      res.json(await auth.login(credentials(req.body)));
    },
    current(req, res) {
      res.json({ user: { id: req.user.id, username: req.user.username } });
    },
    async logout(req, res) {
      await auth.logout(req.user);
      res.status(204).end();
    },
  };
}
