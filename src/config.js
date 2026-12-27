export function readConfig(env = process.env) {
  const mongodbUri = env.MONGODB_URI?.trim();
  if (!mongodbUri || !/^mongodb(?:\+srv)?:\/\//.test(mongodbUri)) {
    throw new Error(
      "Set the MONGODB_URI environment variable to your MongoDB connection string.",
    );
  }

  const production = env.NODE_ENV === "production";
  const frontendOrigin =
    env.FRONTEND_ORIGIN || (production ? "" : "http://localhost:5173");
  let parsedOrigin;
  try {
    parsedOrigin = new URL(frontendOrigin);
  } catch {
    throw new Error("Set FRONTEND_ORIGIN to the exact frontend origin.");
  }
  if (
    parsedOrigin.origin !== frontendOrigin ||
    !["http:", "https:"].includes(parsedOrigin.protocol) ||
    (production && parsedOrigin.protocol !== "https:")
  ) {
    throw new Error(
      "FRONTEND_ORIGIN must be an exact origin with no trailing slash. Use HTTPS in production.",
    );
  }

  const port = Number(env.PORT || 4000);
  const trustProxyHops = Number(env.TRUST_PROXY_HOPS || 0);
  if (
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65535 ||
    !Number.isInteger(trustProxyHops) ||
    trustProxyHops < 0 ||
    trustProxyHops > 10
  ) {
    throw new Error("PORT or TRUST_PROXY_HOPS is invalid.");
  }

  return {
    mongodbUri,
    frontendOrigin,
    port,
    trustProxyHops,
    databaseName: env.MONGODB_DB || "commons",
  };
}
