import { HttpError } from "../lib/errors.js";
import { pageLimit, postId, textField } from "../lib/validation.js";
import { normalizeImage } from "../services/image.service.js";

export function postsController(posts) {
  return {
    async list(req, res) {
      const { cursor, limit } = req.query;
      res.json(
        await posts.list({
          cursor,
          limit: pageLimit(limit, 10),
          user: req.user,
        }),
      );
    },
    async create(req, res) {
      const text = textField(req.body?.text, "Post", 1000, { optional: true });
      if (!text && !req.file)
        throw new HttpError(400, "Write a post or attach a photo.");
      const image = await normalizeImage(req.file);
      res.status(201).json(await posts.create({ text, image, user: req.user }));
    },
    async image(req, res) {
      const bytes = await posts.image(postId(req.params.id));
      res.set("Cross-Origin-Resource-Policy", "cross-origin");
      res.set("Cache-Control", "public, max-age=86400");
      res.type("image/webp").send(bytes);
    },
    async like(req, res) {
      res.json(
        await posts.like(postId(req.params.id), req.user, req.method === "PUT"),
      );
    },
    async comments(req, res) {
      const { before, limit } = req.query;
      if (
        before !== undefined &&
        (typeof before !== "string" || !/^[1-9]\d{0,3}$/.test(before))
      ) {
        throw new HttpError(400, "Invalid comment cursor.");
      }
      res.json(
        await posts.comments(
          postId(req.params.id),
          before === undefined ? undefined : Number(before),
          pageLimit(limit, 10),
        ),
      );
    },
    async comment(req, res) {
      const text = textField(req.body?.text, "Comment", 500);
      res
        .status(201)
        .json(await posts.comment(postId(req.params.id), req.user, text));
    },
  };
}
