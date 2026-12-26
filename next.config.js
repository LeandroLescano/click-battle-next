// eslint-disable-next-line @typescript-eslint/no-require-imports, no-undef
const {getRobotsHeadersForVercelEnv} = require("./lib/seo/noindexHeaders.cjs");

/* eslint-disable no-undef */
const sentryEnabled = process.env.SENTRY_ENABLED === "true";
/** @type {import('next').NextConfig} */
const nextConfig = {
  // This repository deploys on its own, even if a parent has a lockfile.
  outputFileTracingRoot: __dirname,
  reactStrictMode: false,
  // The indexed HTML for Googlebot placed canonical tags after </head>.
  // These localized tags are local lookups. Resolve them before streaming.
  htmlLimitedBots: /.*/,
  images: {
    unoptimized: true
  },
  env: {
    apiKey: process.env.API_KEY,
    authDomain: process.env.AUTH_DOMAIN,
    databaseURL: process.env.DATABASE_URL,
    projectId: process.env.PROJECT_ID,
    storageBucket: process.env.STORAGE_BUCKET,
    messagingSenderId: process.env.MESSAGING_SENDER_ID,
    appId: process.env.APP_ID,
    measurementId: process.env.MEASUREMENT_ID,
    SENTRY_ENABLED: String(sentryEnabled),
    NEXT_PUBLIC_ADSENSE_PUBLISHER_ID:
      process.env.NEXT_PUBLIC_ADSENSE_PUBLISHER_ID,
    NEXT_PUBLIC_ADS_ENABLED: process.env.NEXT_PUBLIC_ADS_ENABLED,
    NEXT_PUBLIC_DEPLOYMENT_ENV: process.env.VERCEL_ENV ?? "local",
    SENTRY_DSN: process.env.SENTRY_DSN
  },
  async headers() {
    return [
      ...getRobotsHeadersForVercelEnv(process.env.VERCEL_ENV),
      ...["/game/:path*", "/legacy/game/:path*"].map((source) => ({
        source,
        headers: [{key: "Referrer-Policy", value: "no-referrer"}]
      }))
    ];
  },
  webpack(config, {isServer}) {
    // No telemetry calls run when disabled. Keep the SDK out of public chunks.
    if (!isServer && !sentryEnabled)
      config.resolve.alias["@sentry/nextjs$"] = false;

    config.ignoreWarnings = [
      ...(config.ignoreWarnings || []),
      {
        module:
          /(@prisma[\\/]instrumentation|@fastify[\\/]otel|@opentelemetry[\\/]instrumentation)/,
        message:
          /Critical dependency: the request of a dependency is an expression/
      }
    ];

    return config;
  }
};

module.exports = sentryEnabled
  ? // eslint-disable-next-line @typescript-eslint/no-require-imports, @typescript-eslint/no-var-requires
    require("@sentry/nextjs/config").withSentryConfig(nextConfig, {
      silent: true,
      telemetry: false,
      org: "leandro-lescano",
      project: "click-battle",
      sourcemaps: {
        disable: !process.env.SENTRY_AUTH_TOKEN,
        deleteSourcemapsAfterUpload: true
      }
    })
  : nextConfig;
