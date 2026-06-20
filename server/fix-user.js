const fs = require('fs');
const bcrypt = require('bcryptjs');
const initSqlJs = require('sql.js');

async function checkAndFix() {
  const SQL = await initSqlJs();
  let db;
  
  if (fs.existsSync('data.db')) {
    console.log('数据库存在，读取中...');
    const fileBuffer = fs.readFileSync('data.db');
    db = new SQL.Database(fileBuffer);
  } else {
    console.log('数据库不存在，创建新数据库...');
    db = new SQL.Database();
    // 创建用户表
    db.run(`CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT UNIQUE NOT NULL,
      username TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      region TEXT DEFAULT '',
      bio TEXT DEFAULT '',
      avatar TEXT DEFAULT '',
      fb TEXT DEFAULT '',
      line TEXT DEFAULT '',
      ig TEXT DEFAULT '',
      tg TEXT DEFAULT '',
      color TEXT DEFAULT '#10b981',
      verified INTEGER DEFAULT 0,
      rating REAL DEFAULT 0,
      review_count INTEGER DEFAULT 0,
      created_at TEXT DEFAULT '',
      name_updated_at TEXT DEFAULT '',
      last_seen TEXT DEFAULT ''
    )`);
  }
  
  // 检查测试用户是否存在
  const result = db.exec("SELECT id, email FROM users WHERE email = 'test@test.com'");
  if (result.length > 0 && result[0].values.length > 0) {
    console.log('测试用户已存在:', result[0].values[0][1]);
  } else {
    console.log('创建测试用户...');
    const passwordHash = bcrypt.hashSync('test123', 12);
    const now = new Date().toISOString();
    db.run(
      'INSERT INTO users (email, username, password_hash, color, created_at, last_seen) VALUES (?, ?, ?, ?, ?, ?)',
      ['test@test.com', '测试用户', passwordHash, '#10b981', now, now]
    );
    
    const userId = db.exec('SELECT last_insert_rowid()')[0].values[0][0];
    console.log('测试用户创建成功，ID:', userId);
  }
  
  // 保存数据库
  fs.writeFileSync('data.db', Buffer.from(db.export()));
  console.log('数据库保存完成');
  
  // 测试登录
  const user = db.exec("SELECT password_hash FROM users WHERE email = 'test@test.com'")[0].values[0][0];
  const match = bcrypt.compareSync('test123', user);
  console.log('密码验证:', match ? '成功' : '失败');
}

checkAndFix().catch(err => console.error('错误:', err.message));