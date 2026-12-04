// Aplica as migrations de ./migrations, em ordem, no DATABASE_URL. Cada arquivo roda numa transação e
// fica registrado em schema_migrations; o que já rodou não roda de novo.
//   npm run db:migrate   (tsx: lê os nomes das variáveis de src/config.ts)
// Sem top-level await, de propósito: o arquivo roda como CommonJS, como o src/config.ts. Como .mts
// (ESM importando o config em CommonJS), o Node 22 não achava os exports nomeados do config.
import { readdirSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";

import pg from "pg";

import { NOMES, env } from "../src/config";

// Em dev, lê o .env.local como o Next lê (variáveis já definidas no ambiente valem mais).
if (existsSync(".env.local")) process.loadEnvFile(".env.local");

async function migrar() {
  const url = env.bancoUrl();
  if (!url) {
    console.error(`Configure ${NOMES.bancoUrl}.`);
    process.exit(1);
  }

  const client = new pg.Client({ connectionString: url, ssl: url.includes("localhost") ? false : { rejectUnauthorized: false } });
  await client.connect();
  try {
    // Bancos que já tinham o controle com o nome antigo (painel_cliente_migrations, versao, aplicada_em)
    // passam para o nome em inglês antes de tudo (migrations/0008 renomeia as demais tabelas).
    await client.query(`
      do $$ begin
        if to_regclass('painel_cliente_migrations') is not null and to_regclass('schema_migrations') is null then
          alter table painel_cliente_migrations rename to schema_migrations;
          alter table schema_migrations rename column versao to version;
          alter table schema_migrations rename column aplicada_em to applied_at;
        end if;
      end $$;
    `);
    await client.query("create table if not exists schema_migrations (version text primary key, applied_at timestamptz not null default now())");
    const feitas = new Set((await client.query<{ version: string }>("select version from schema_migrations")).rows.map((linha) => linha.version));
    const arquivos = readdirSync("migrations").filter((nome) => nome.endsWith(".sql")).sort();
    for (const arquivo of arquivos) {
      if (feitas.has(arquivo)) continue;
      await client.query("begin");
      try {
        await client.query(readFileSync(join("migrations", arquivo), "utf8"));
        await client.query("insert into schema_migrations (version) values ($1)", [arquivo]);
        await client.query("commit");
        console.log(`aplicada ${arquivo}`);
      } catch (error) {
        await client.query("rollback");
        console.error(`falhou ${arquivo}: ${(error as Error).message}`);
        process.exit(1);
      }
    }
    console.log("banco em dia");
  } finally {
    await client.end();
  }
}

migrar().catch((error) => {
  console.error(error);
  process.exit(1);
});
