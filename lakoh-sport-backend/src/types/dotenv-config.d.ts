// "dotenv/config" (loaded first in server.ts) is resolved through the package's exports map,
// which this project's CommonJS type settings don't read; it has no exports of its own.
declare module "dotenv/config";
