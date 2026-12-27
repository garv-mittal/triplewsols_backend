import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { HttpError } from "../lib/errors.js";

const deriveKey = promisify(scrypt);
const scryptOptions = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
const dummySalt = randomBytes(16);
const dummyKey = randomBytes(64);
const sessionDuration = 24 * 60 * 60 * 1000;

const digestToken = (token) => createHash("sha256").update(token).digest("hex");

function profile(user) {
  return { id: user._id.toHexString(), username: user.username };
}

export function createAuthService(users) {
  return {
    async signup({ email, username, password }) {
      const salt = randomBytes(16);
      const key = await deriveKey(password, salt, 64, scryptOptions);
      try {
        await users.insertOne({
          email,
          username,
          usernameKey: username.toLowerCase(),
          salt: salt.toString("hex"),
          passwordHash: key.toString("hex"),
          sessions: [],
          createdAt: new Date(),
        });
      } catch (error) {
        if (error.code === 11000)
          throw new HttpError(
            409,
            "That email or username is already registered.",
          );
        throw error;
      }
    },

    async login({ email, password }) {
      const user = await users.findOne({ email });
      const salt = user ? Buffer.from(user.salt, "hex") : dummySalt;
      const expected = user ? Buffer.from(user.passwordHash, "hex") : dummyKey;
      const key = await deriveKey(password, salt, 64, scryptOptions);
      if (!timingSafeEqual(key, expected) || !user) {
        throw new HttpError(401, "Email or password is incorrect.");
      }

      const token = randomBytes(32).toString("base64url");
      const now = new Date();
      const expiresAt = new Date(now.getTime() + sessionDuration);
      const session = { digest: digestToken(token), expiresAt };
      // Update atomically so parallel logins cannot overwrite one another.
      await users.updateOne({ _id: user._id }, [
        {
          $set: {
            sessions: {
              $slice: [
                {
                  $concatArrays: [
                    {
                      $filter: {
                        input: "$sessions",
                        as: "session",
                        cond: { $gt: ["$$session.expiresAt", now] },
                      },
                    },
                    [session],
                  ],
                },
                -8,
              ],
            },
          },
        },
      ]);
      return { token, user: profile(user) };
    },

    async authenticate(token) {
      const digest = digestToken(token);
      const user = await users.findOne(
        {
          sessions: { $elemMatch: { digest, expiresAt: { $gt: new Date() } } },
        },
        { projection: { username: 1 } },
      );
      if (!user)
        throw new HttpError(
          401,
          "Your session has ended. Sign in to continue.",
        );
      return { ...profile(user), objectId: user._id, digest };
    },

    async logout(user) {
      await users.updateOne(
        { _id: user.objectId },
        { $pull: { sessions: { digest: user.digest } } },
      );
    },
  };
}
