#!/usr/bin/expect -f

set timeout 300
set local_path "/Users/1z/Downloads/scdarymkt3"
set server_ip "8.213.222.70"
set server_path "/opt/funoshi"

# Password
set password "@Asdf1234"

# Sync files (exclude node_modules, dist, .git, .db, .env)
spawn rsync -avz --exclude node_modules --exclude '*.db' --exclude '*.bak' --exclude '.git' --exclude '.env' --exclude 'dist' --exclude '.DS_Store' $local_path/ root@$server_ip:$server_path/
expect {
    "password:" {
        send "$password\r"
    }
    eof {
        exit 0
    }
}
expect eof

# Build on server
spawn ssh root@$server_ip "cd $server_path && npm run build 2>&1"
expect {
    "password:" {
        send "$password\r"
    }
    eof {
        exit 0
    }
}
expect eof

# Restart server using PM2
spawn ssh root@$server_ip "cd $server_path && pm2 restart funoshi 2>&1 || (pm2 start server/index.js --name funoshi && pm2 save)"
expect {
    "password:" {
        send "$password\r"
    }
    eof {
        exit 0
    }
}
expect eof

puts "\nDeployment completed!"
