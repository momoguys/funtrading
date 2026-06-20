const fs = require('fs');
const bcrypt = require('bcryptjs');
const initSqlJs = require('sql.js');

async function testLogin() {
  const SQL = await initSqlJs();
  
  // 检查数据库路径
  const dbPath = '/Users/1z/Downloads/scdarymkt3/server/data.db';
  console.log('数据库路径:', dbPath);
  console.log('文件存在:', fs.existsSync(dbPath));
  
  const db = new SQL.Database(fs.readFileSync(dbPath));
  
  // 查询用户
  const result = db.exec("SELECT * FROM users WHERE email = 'test@test.com'");
  console.log('查询结果:', result.length > 0 ? '找到用户' : '未找到用户');
  
  if (result.length > 0 && result[0].values.length > 0) {
    const row = result[0].values[0];
    console.log('用户ID:', row[0]);
    console.log('邮箱:', row[1]);
    console.log('用户名:', row[2]);
    console.log('密码哈希前50位:', row[3]?.substring(0, 50));
    
    // 验证密码
    const match = bcrypt.compareSync('test123', row[3]);
    console.log('密码验证结果:', match);
  }
  
  // 测试直接查询
  const allUsers = db.exec("SELECT id, email FROM users LIMIT 5");
  console.log('\n所有用户(前5个):');
  if (allUsers.length > 0) {
    allUsers[0].values.forEach(user => {
      console.log(`  ID: ${user[0]}, Email: ${user[1]}`);
    });
  }
}

testLogin().catch(err => console.error('错误:', err.message));