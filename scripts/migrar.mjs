// Aplica as migrations de ./migrations, em ordem, no DATABASE_URL. Cada arquivo roda numa transação e
// fica registrado em painel_cliente_migrations; o que já rodou não roda de novo.
//   npm run db:migrate
import { readdirSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";

import pg from "pg";

// Em dev, lê o .env.local como o Next lê (variáveis já definidas no ambiente valem mais).
if (existsSync(".env.local")) {
  for (const linha of readFileSync(".env.local", "utf8").split("\n")) {
    const m = linha.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("Configure DATABASE_URL.");
  process.exit(1);
}

const client = new pg.Client({ connectionString: url, ssl: url.includes("localhost") ? false : { rejectUnauthorized: false } });
await client.connect();
try {
  await client.query(
    "create table if not exists painel_cliente_migrations (versao text primary key, aplicada_em timestamptz not null default now())",
  );
  const feitas = new Set((await client.query("select versao from painel_cliente_migrations")).rows.map((linha) => linha.versao));
  const arquivos = readdirSync("migrations").filter((nome) => nome.endsWith(".sql")).sort();
  for (const arquivo of arquivos) {
    if (feitas.has(arquivo)) continue;
    await client.query("begin");
    try {
      await client.query(readFileSync(join("migrations", arquivo), "utf8"));
      await client.query("insert into painel_cliente_migrations (versao) values ($1)", [arquivo]);
      await client.query("commit");
      console.log(`aplicada ${arquivo}`);
    } catch (error) {
      await client.query("rollback");
      console.error(`falhou ${arquivo}: ${error.message}`);
      process.exit(1);
    }
  }
  console.log("banco em dia");
} finally {
  await client.end();
}
