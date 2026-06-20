const path = require('path');
const fs = require('fs');
const initSqlJs = require('sql.js');

const DB_PATH = path.join(__dirname, '..', 'server', 'data.db');

async function updateCID() {
  const SQL = await initSqlJs();
  const buf = fs.readFileSync(DB_PATH);
  const db = new SQL.Database(buf);

  // Update combo items to use CID prefix
  db.run("UPDATE items SET pid = ('CID' || SUBSTR('000000' || id, -6, 6)) WHERE combo_flag = 1");
  
  // Update single items to use PID prefix
  db.run("UPDATE items SET pid = ('PID' || SUBSTR('000000' || id, -6, 6)) WHERE combo_flag = 0 OR combo_flag IS NULL");

  // Save
  const data = db.export();
  fs.writeFileSync(DB_PATH, Buffer.from(data));

  // Show stats
  const cidRes = db.exec("SELECT COUNT(*) FROM items WHERE pid LIKE 'CID%'");
  const pidRes = db.exec("SELECT COUNT(*) FROM items WHERE pid LIKE 'PID%'");
  const totalRes = db.exec("SELECT COUNT(*) FROM items");

  console.log(`Total items: ${totalRes[0].values[0][0]}`);
  console.log(`CID (Combo): ${cidRes[0].values[0][0]}`);
  console.log(`PID (Single): ${pidRes[0].values[0][0]}`);

  db.close();
  console.log('Done!');
}

updateCID().catch(e => console.error(e));