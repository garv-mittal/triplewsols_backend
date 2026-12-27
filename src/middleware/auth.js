import { HttpError } from "../lib/errors.js";

export function authenticate(auth, { optional = false } = {}) {
  return async (req, _res, next) => {
    const header = req.get("authorization");
    if (!header && optional) return next();
    const match = /^Bearer ([A-Za-z0-9_-]{43})$/i.exec(header || "");
    if (!match) throw new HttpError(401, "Sign in to continue.");
    req.user = await auth.authenticate(match[1]);
    next();
  };
}
