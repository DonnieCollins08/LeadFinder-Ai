import { pool } from '../server/db';
import { rescoreBusinesses } from '../server/services/rescore';
console.log('rescored', await rescoreBusinesses(pool, null)); await pool.end();
