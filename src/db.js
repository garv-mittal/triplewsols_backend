import { MongoClient } from "mongodb";

export async function connectDatabase(config) {
  const client = new MongoClient(config.mongodbUri, {
    serverSelectionTimeoutMS: 8000,
  });
  try {
    await client.connect();
    const db = client.db(config.databaseName);
    const users = db.collection("users");
    const posts = db.collection("posts");
    await Promise.all([
      users.createIndexes([
        { key: { email: 1 }, unique: true },
        { key: { usernameKey: 1 }, unique: true },
        { key: { "sessions.digest": 1 }, unique: true, sparse: true },
      ]),
      posts.createIndex({ createdAt: -1, _id: -1 }),
    ]);
    return { users, posts, close: () => client.close() };
  } catch (error) {
    await client.close();
    throw error;
  }
}
