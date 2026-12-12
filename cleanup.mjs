import mysql from 'mysql2/promise';
const c=await mysql.createConnection(process.env.DATABASE_URL);
await c.query('DELETE FROM user_data_backups WHERE email=?',['staging-test@omni-life.test']);
await c.query('DELETE FROM user_data WHERE email=?',['staging-test@omni-life.test']);
const [u]=await c.query('SELECT COUNT(*) n FROM user_data');
const [b]=await c.query('SELECT COUNT(*) n FROM user_data_backups');
const [t]=await c.query('SELECT COUNT(*) n FROM information_schema.tables WHERE table_schema="omnilife"');
console.log('tables',t[0].n,'user_data rows',u[0].n,'backups',b[0].n);
await c.end();
