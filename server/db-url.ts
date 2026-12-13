// Database link: DATABASE_URL if set, otherwise built from DBPASSWORD + DB_USER + DB_HOST
// (so hosts like Render only need the plain password, with symbols safely encoded).
export function databaseUrlFromEnv(env: NodeJS.ProcessEnv = process.env): string {
  if (env.DATABASE_URL) return env.DATABASE_URL;
  const pw = env.DBPASSWORD || env.DB_PASSWORD;
  if (pw && env.DB_USER && env.DB_HOST) {
    return `postgresql://${env.DB_USER}:${encodeURIComponent(pw.trim())}@${env.DB_HOST}:${env.DB_PORT || 5432}/${env.DB_NAME || 'postgres'}`;
  }
  return 'postgres://postgres:postgres@127.0.0.1:54329/leadfinder';
}
