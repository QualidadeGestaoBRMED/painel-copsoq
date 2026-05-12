const fs = require("fs");
const { Pool } = require("pg");

function readEnvFile() {
  if (!fs.existsSync(".env")) return {};

  return fs
    .readFileSync(".env", "utf8")
    .split(/\r?\n/)
    .reduce((env, line) => {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) return env;

      const match = trimmed.match(/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/);
      if (!match) return env;

      let value = match[2].trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }

      env[match[1]] = value;
      return env;
    }, {});
}

async function main() {
  const env = { ...readEnvFile(), ...process.env };
  const connectionString = env.DATABASE_URL || env.POSTGRES_URL;

  if (!connectionString) {
    throw new Error("DATABASE_URL/POSTGRES_URL não encontrado no .env.");
  }

  const pool = new Pool({
    connectionString,
    max: 1,
    idleTimeoutMillis: 5_000,
    connectionTimeoutMillis: 10_000,
  });

  try {
    await pool.query("delete from dashboard_pesquisa_snapshot_items");
    await pool.query("delete from dashboard_rows");
    await pool.query("delete from dashboard_pipefy_card_relations");
    await pool.query("delete from dashboard_pipefy_cards");
    await pool.query("delete from dashboard_snapshot_meta where cache_key = $1", [
      "nr1-dashboard-v1",
    ]);
    const result = await pool.query(
      "delete from dashboard_cache where cache_key = $1",
      ["nr1-dashboard-v1"],
    );
    await pool.query(
      "delete from dashboard_cache_refresh_lock where cache_key = $1",
      ["nr1-dashboard-v1"],
    );

    console.log(
      `Snapshot removida (${result.rowCount ?? 0} registro). Reabra o dashboard para sincronizar com o Pipefy.`,
    );
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
