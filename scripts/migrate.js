import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import { pool } from '../src/db.js';
const sql=await readFile(new URL('../database/schema.sql',import.meta.url),'utf8');
const statements=sql.split(';').map(s=>s.trim()).filter(Boolean);
for(const statement of statements) await pool.query(statement);
await pool.end();
console.log(`Applied ${statements.length} schema statements.`);
