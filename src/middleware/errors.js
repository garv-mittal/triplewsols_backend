import multer from "multer";
import { HttpError } from "../lib/errors.js";

export function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);
  if (error instanceof HttpError)
    return res.status(error.status).json({ message: error.message });
  if (error instanceof multer.MulterError) {
    if (error.code === "LIMIT_FILE_SIZE") {
      return res
        .status(413)
        .json({ message: "Images must be smaller than 5 MB." });
    }
    return res
      .status(400)
      .json({ message: "The post includes invalid upload fields." });
  }
  if (error.type === "entity.too.large") {
    return res.status(413).json({ message: "The request is too large." });
  }
  if (error.type === "entity.parse.failed" || error.status === 400) {
    return res.status(400).json({ message: "The request could not be read." });
  }
  if (error.status === 415) {
    return res
      .status(415)
      .json({ message: "The request encoding is unsupported." });
  }
  console.error("Request failed", {
    method: req.method,
    name: error.name,
    code: error.code,
  });
  return res
    .status(500)
    .json({ message: "Something went wrong. Please try again." });
}
