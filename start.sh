#!/bin/bash

# AI Docs 内容审查工具 - 一键启动脚本

# 颜色定义
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m' # No Color

echo -e "${GREEN}=== AI Docs 内容审查工具 启动中 ===${NC}"

# 1. 检查环境变量
if [ ! -f "backend/.env" ]; then
    echo -e "${YELLOW}[!] 未发现 backend/.env 文件，正在从模板创建...${NC}"
    cp backend/.env.example backend/.env
    echo -e "${RED}[!] 请编辑 backend/.env 文件并填写 DEEPSEEK_API_KEY 后重新启动。${NC}"
    exit 1
fi

# 2. 后端准备
echo -e "${GREEN}[*] 正在配置后端环境...${NC}"
cd backend
if [ ! -d "venv" ]; then
    python3 -m venv venv
fi
source venv/bin/activate
pip install -r requirements.txt --quiet
cd ..

# 3. 前端准备
echo -e "${GREEN}[*] 正在配置前端环境...${NC}"
cd frontend
if [ ! -d "node_modules" ]; then
    npm install --quiet
fi
cd ..

# 4. 启动服务
echo -e "${GREEN}[*] 正在启动服务...${NC}"

# 捕获退出信号
trap "kill 0" EXIT

# 启动后端 (Flask)
cd backend
source venv/bin/activate
python3 main.py > ../backend.log 2>&1 &
BACKEND_PID=$!
echo -e "${GREEN}[+] 后端已启动 (PID: $BACKEND_PID)，日志详见 backend.log${NC}"
cd ..

# 启动前端 (Vite)
cd frontend
npm run dev -- --port 5174 --host > ../frontend.log 2>&1 &
FRONTEND_PID=$!
echo -e "${GREEN}[+] 前端已启动 (PID: $FRONTEND_PID)，日志详见 frontend.log${NC}"
cd ..

echo -e "${GREEN}========================================${NC}"
echo -e "${GREEN}访问地址: http://localhost:5174${NC}"
echo -e "${GREEN}后端地址: http://localhost:8000${NC}"
echo -e "${YELLOW}按下 Ctrl+C 停止所有服务${NC}"
echo -e "${GREEN}========================================${NC}"

# 保持脚本运行
wait
