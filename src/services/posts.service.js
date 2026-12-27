import { ObjectId } from "mongodb";
import { HttpError } from "../lib/errors.js";
import { postId } from "../lib/validation.js";

const maxLikes = 10_000;
const maxComments = 2_000;
const notFound = () => new HttpError(404, "Post not found.");

function feedProjection(user) {
  return {
    _id: 0,
    id: { $toString: "$_id" },
    author: "$author.username",
    text: 1,
    createdAt: 1,
    image: {
      $cond: [
        { $eq: [{ $type: "$image" }, "object"] },
        { width: "$image.width", height: "$image.height" },
        null,
      ],
    },
    likesCount: { $size: "$likes" },
    commentsCount: { $size: "$comments" },
    liked: user
      ? { $in: [user.objectId, "$likes.userId"] }
      : { $literal: false },
  };
}

function cursorFilter(cursor) {
  if (cursor === undefined) return {};
  const match =
    typeof cursor === "string" && /^(\d{13})\.([a-f0-9]{24})$/.exec(cursor);
  if (!match) throw new HttpError(400, "Invalid feed cursor.");
  const createdAt = new Date(Number(match[1]));
  return {
    $or: [
      { createdAt: { $lt: createdAt } },
      { createdAt, _id: { $lt: postId(match[2]) } },
    ],
  };
}

function commentView(comment) {
  return {
    id: comment._id.toHexString(),
    author: comment.author.username,
    text: comment.text,
    createdAt: comment.createdAt,
  };
}

export function createPostsService(posts) {
  async function stats(id, user) {
    const [post] = await posts
      .aggregate([{ $match: { _id: id } }, { $project: feedProjection(user) }])
      .toArray();
    if (!post) throw notFound();
    return {
      likesCount: post.likesCount,
      commentsCount: post.commentsCount,
      liked: post.liked,
    };
  }

  return {
    async list({ cursor, limit, user }) {
      const items = await posts
        .aggregate([
          { $match: cursorFilter(cursor) },
          { $sort: { createdAt: -1, _id: -1 } },
          { $limit: limit + 1 },
          { $project: feedProjection(user) },
        ])
        .toArray();
      const page = items.slice(0, limit);
      const last = page.at(-1);
      const nextCursor =
        items.length > limit ? `${last.createdAt.getTime()}.${last.id}` : null;
      return { items: page, nextCursor };
    },

    async create({ user, text, image }) {
      const author = { userId: user.objectId, username: user.username };
      const createdAt = new Date();
      const result = await posts.insertOne({
        author,
        text,
        ...(image && { image }),
        createdAt,
        likes: [],
        comments: [],
      });
      return {
        id: result.insertedId.toHexString(),
        author: user.username,
        text,
        createdAt,
        image: image ? { width: image.width, height: image.height } : null,
        likesCount: 0,
        commentsCount: 0,
        liked: false,
      };
    },

    async image(id) {
      const post = await posts.findOne(
        { _id: id },
        { projection: { "image.bytes": 1 } },
      );
      if (!post?.image?.bytes) throw notFound();
      return Buffer.from(post.image.bytes.value());
    },

    async like(id, user, liked) {
      if (liked) {
        // Test membership and capacity in the same atomic update as the write.
        await posts.updateOne(
          {
            _id: id,
            "likes.userId": { $ne: user.objectId },
            [`likes.${maxLikes - 1}`]: { $exists: false },
          },
          {
            $push: {
              likes: { userId: user.objectId, username: user.username },
            },
          },
        );
      } else {
        await posts.updateOne(
          { _id: id },
          { $pull: { likes: { userId: user.objectId } } },
        );
      }
      const result = await stats(id, user);
      if (liked && !result.liked && result.likesCount >= maxLikes) {
        throw new HttpError(409, "This post has reached its like limit.");
      }
      return result;
    },

    async comments(id, before, limit) {
      const size = { $size: "$comments" };
      const end = before === undefined ? size : { $min: [size, before] };
      const [page] = await posts
        .aggregate([
          { $match: { _id: id } },
          { $project: { comments: 1, end } },
          { $set: { start: { $max: [0, { $subtract: ["$end", limit] }] } } },
          {
            $project: {
              start: 1,
              items: {
                $cond: [
                  { $gt: ["$end", "$start"] },
                  {
                    $reverseArray: {
                      $slice: [
                        "$comments",
                        "$start",
                        { $subtract: ["$end", "$start"] },
                      ],
                    },
                  },
                  [],
                ],
              },
            },
          },
        ])
        .toArray();
      if (!page) throw notFound();
      return {
        items: page.items.map(commentView),
        nextCursor: page.start || null,
      };
    },

    async comment(id, user, text) {
      const comment = {
        _id: new ObjectId(),
        author: { userId: user.objectId, username: user.username },
        text,
        createdAt: new Date(),
      };
      const result = await posts.updateOne(
        {
          _id: id,
          [`comments.${maxComments - 1}`]: { $exists: false },
        },
        { $push: { comments: comment } },
      );
      const counts = await stats(id, user);
      if (!result.modifiedCount)
        throw new HttpError(409, "This post has reached its comment limit.");
      return {
        comment: commentView(comment),
        commentsCount: counts.commentsCount,
      };
    },
  };
}
