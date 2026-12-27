import sharp from "sharp";
import { HttpError } from "../lib/errors.js";

export async function normalizeImage(file) {
  if (!file) return undefined;
  try {
    const image = sharp(file.buffer, { limitInputPixels: 20_000_000 });
    const { format } = await image.metadata();
    if (!["jpeg", "png", "webp"].includes(format))
      throw new Error("Unsupported image");
    // Converting the decoded image strips metadata and stores a single safe output format.
    const result = await image
      .rotate()
      .resize({
        width: 1600,
        height: 1600,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: 82 })
      .toBuffer({ resolveWithObject: true });
    return {
      bytes: result.data,
      width: result.info.width,
      height: result.info.height,
    };
  } catch {
    throw new HttpError(
      400,
      "Upload a valid JPEG, PNG or WebP image up to 20 megapixels.",
    );
  }
}
