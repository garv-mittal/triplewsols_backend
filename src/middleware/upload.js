import multer from "multer";
import { HttpError } from "../lib/errors.js";

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 1,
    fields: 1,
    fieldSize: 8000,
    parts: 3,
  },
});

export const uploadPost = [
  (req, _res, next) => {
    if (!req.is(["application/json", "multipart/form-data"])) {
      throw new HttpError(415, "Send a JSON or multipart form request.");
    }
    next();
  },
  upload.single("image"),
];
