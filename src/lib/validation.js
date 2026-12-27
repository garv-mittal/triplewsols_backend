import { ObjectId } from "mongodb";
import { HttpError } from "./errors.js";

export function textField(value, name, max, { optional = false } = {}) {
  if (optional && value === undefined) return "";
  if (typeof value !== "string")
    throw new HttpError(400, `${name} must be text.`);
  const text = value.trim();
  if ((!optional && !text) || text.length > max) {
    throw new HttpError(
      400,
      `${name} must be ${optional ? "at most" : "1 to"} ${max} characters.`,
    );
  }
  return text;
}

export function credentials(body, signup = false) {
  const email = textField(body?.email, "Email", 254).toLowerCase();
  const password = body?.password;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new HttpError(400, "Enter a valid email address.");
  }
  if (
    typeof password !== "string" ||
    password.length < 12 ||
    password.length > 128
  ) {
    throw new HttpError(400, "Password must be 12 to 128 characters.");
  }
  const username = signup
    ? textField(body?.username, "Username", 24)
    : undefined;
  if (signup && !/^[A-Za-z0-9_]{3,24}$/.test(username)) {
    throw new HttpError(
      400,
      "Use 3 to 24 letters, numbers or underscores for your username.",
    );
  }
  return { email, password, username };
}

export function postId(value) {
  if (typeof value !== "string" || !/^[a-f0-9]{24}$/i.test(value)) {
    throw new HttpError(400, "Invalid post ID.");
  }
  return new ObjectId(value);
}

export function pageLimit(value, fallback) {
  if (value === undefined) return fallback;
  if (typeof value !== "string" || !/^([1-9]|[12][0-9]|30)$/.test(value)) {
    throw new HttpError(400, "Limit must be between 1 and 30.");
  }
  return Number(value);
}
