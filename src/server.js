import { createApp } from "./app.js";
import { readConfig } from "./config.js";
import { connectDatabase } from "./db.js";

async function start() {
  const config = readConfig();
  let db;
  try {
    db = await connectDatabase(config);
  } catch (error) {
    console.error("MongoDB startup failed.", {
      name: error.name,
      code: error.code,
      message: error.message,
    });
    throw new Error(
      "MongoDB connection or index setup failed. Check the startup details above.",
    );
  }

  const server = createApp(config, db).listen(config.port, () => {
    console.log(`Commons API listening on port ${config.port}.`);
  });
  server.on("error", async (error) => {
    console.error("HTTP server could not start.", error.code);
    await db.close();
    process.exitCode = 1;
  });

  const stop = () => {
    const timeout = setTimeout(() => {
      server.closeAllConnections();
    }, 10_000);
    timeout.unref();
    server.close(async () => {
      clearTimeout(timeout);
      await db.close();
    });
  };
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
}

start().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
