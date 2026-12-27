import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import { createServer } from "node:net";
import { test } from "node:test";
import sharp from "sharp";
import { createApp } from "../src/app.js";
import { connectDatabase } from "../src/db.js";
import { readConfig } from "../src/config.js";

test("startup rejects the database placeholder", () => {
  assert.throws(
    () => readConfig({ MONGODB_URI: "replace_with_your_mongodb_uri" }),
    /MONGODB_URI/,
  );
});

test("public feed and authenticated social actions", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "commons-test-"));
  const probe = createServer().listen(0, "127.0.0.1");
  await once(probe, "listening");
  const port = probe.address().port;
  await new Promise((resolve) => probe.close(resolve));
  const mongo = spawn(
    "mongod",
    [
      "--dbpath",
      directory,
      "--bind_ip",
      "127.0.0.1",
      "--port",
      String(port),
      "--logpath",
      join(directory, "mongo.log"),
    ],
    { windowsHide: true, stdio: "ignore" },
  );
  await once(mongo, "spawn");
  let db, server;
  t.after(async () => {
    if (server) await new Promise((resolve) => server.close(resolve));
    await db?.close();
    if (mongo.exitCode === null && mongo.signalCode === null) {
      const exit = once(mongo, "exit");
      mongo.kill();
      await exit;
    }
    await rm(directory, { recursive: true, force: true, maxRetries: 3 });
  });
  const origin = "http://localhost:5173";
  const config = readConfig({
    MONGODB_URI: `mongodb://127.0.0.1:${port}`,
    FRONTEND_ORIGIN: origin,
  });
  db = await connectDatabase(config);
  server = createApp(config, db).listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = `http://127.0.0.1:${server.address().port}/api`;
  async function call(
    method,
    path,
    status,
    { token, body, headers = {} } = {},
  ) {
    const form = body instanceof FormData;
    const response = await fetch(base + path, {
      method,
      headers: {
        ...(body && !form && { "Content-Type": "application/json" }),
        ...(token && { Authorization: "Bearer " + token }),
        ...headers,
      },
      body: form ? body : JSON.stringify(body),
    });
    if (response.status !== status)
      assert.fail(
        `${method} ${path}: ${response.status} ${await response.text()}`,
      );
    return response;
  }

  const preflight = await call("OPTIONS", "/posts", 204, {
    headers: { Origin: origin, "Access-Control-Request-Method": "POST" },
  });
  assert.equal(preflight.headers.get("access-control-allow-origin"), origin);
  await call("GET", "/posts", 403, {
    headers: { Origin: "https://elsewhere.example" },
  });
  await call("POST", "/posts", 401);
  const password = randomBytes(24).toString("hex");
  const tokens = [];
  for (const username of ["River", "Fern"]) {
    const body = { username, email: username + "@example.test", password };
    await call("POST", "/auth/signup", 201, { body });
    await call("POST", "/auth/signup", 409, { body });
    const login = await (
      await call("POST", "/auth/login", 200, { body })
    ).json();
    tokens.push(login.token);
  }
  const [author, token] = tokens;
  await call("POST", "/posts", 400, { token, body: { text: " " } });
  const post = await (
    await call("POST", "/posts", 201, {
      token: author,
      body: { text: "Hello Commons" },
    })
  ).json();
  for (const caption of ["", "Photo with text"]) {
    const form = new FormData();
    const bytes = await sharp({
      create: { width: 4, height: 3, channels: 3, background: "green" },
    })
      .png()
      .toBuffer();
    form.set("image", new Blob([bytes], { type: "image/png" }), "photo.png");
    if (caption) form.set("text", caption);
    const photo = await (
      await call("POST", "/posts", 201, { token: author, body: form })
    ).json();
    const image = await call("GET", "/posts/" + photo.id + "/image", 200);
    assert.equal(
      (await sharp(Buffer.from(await image.arrayBuffer())).metadata()).format,
      "webp",
    );
  }
  const first = await (await call("GET", "/posts?limit=2", 200)).json();
  assert.equal(first.items.length, 2);
  const second = await (
    await call("GET", "/posts?limit=2&cursor=" + first.nextCursor, 200)
  ).json();
  assert.equal(second.items[0].id, post.id);
  const path = "/posts/" + post.id;
  await call("PUT", path + "/like", 401);
  await call("POST", path + "/comments", 401);
  const likes = await Promise.all(
    [1, 2].map(async () =>
      (await call("PUT", path + "/like", 200, { token })).json(),
    ),
  );
  assert.ok(likes.every((like) => like.likesCount === 1));
  for (const text of ["First comment", "Second comment"]) {
    await call("POST", path + "/comments", 201, { token, body: { text } });
  }
  const comments = await (
    await call("GET", path + "/comments?limit=1", 200)
  ).json();
  assert.equal(comments.items[0].author, "Fern");
  assert.equal(comments.items[0].text, "Second comment");
  const older = await (
    await call("GET", path + "/comments?before=" + comments.nextCursor, 200)
  ).json();
  assert.equal(older.items[0].text, "First comment");
  const unlike = await (
    await call("DELETE", path + "/like", 200, { token })
  ).json();
  assert.equal(unlike.likesCount, 0);
  assert.equal(unlike.commentsCount, 2);
  await call("POST", "/auth/logout", 204, { token });
  await call("GET", "/auth/me", 401, { token });
});
