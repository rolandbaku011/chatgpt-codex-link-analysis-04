# 打包说明

## 扫码与售后

- 大恐龙的小铺：https://dkl118.com/
- QQ 交流群：1093370579

<img src="app/public/assets/qq-group-1093370579.png" alt="QQ 交流群二维码，群号 1093370579" width="260" />

## 包内容

本包是脱敏后的项目交付包，包含：

- `app/`：FastAPI 后端、前端页面、CLI、Docker 配置、依赖文件。
- `docs/`：项目说明、历史报告、当前打包说明。
- `README.md`：本文件副本，放在包根目录方便先读。

## 已排除内容

打包时不会包含：

- `.git/`
- `app/access_token.txt`
- `app/data/`
- `run-output/`
- `run-logs/`
- `__pycache__/`
- `.venv/`
- `*.pyc`
- `*.log`

## 代理脱敏说明

代码包里已经去掉内置代理账号、密码和刷新 URL。

运行时如需代理，请通过环境变量或前端页面输入：

- `OPENAI_PAY_DEFAULT_PROXY`：默认前段代理。
- `OPENAI_PAY_PROVIDER_PROXY`：PayPal provider 阶段代理。
- `OPENAI_PAY_GOPAY_PROVIDER_PROXY`：GoPay provider/二次 confirm 阶段代理。
- `OPENAI_PAY_711_REFRESH_URLS`：可选 JSON 字符串，用于运行时注入代理刷新 URL。

不设置代理变量时，程序会尝试直连；GoPay 二次 confirm 如果需要 ID 出口代理，必须设置 `OPENAI_PAY_GOPAY_PROVIDER_PROXY`。

## 本地前端启动

```powershell
cd .\app
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python -m uvicorn app:app --host 127.0.0.1 --port 8788 --no-access-log
```

打开：

```text
http://127.0.0.1:8788
```

## GoPay CLI

如需运行 CLI，请先准备：

- `app/access_token.txt`
- `app/data/confirm_body.txt`
- 需要代理时设置 `OPENAI_PAY_GOPAY_PROVIDER_PROXY`

运行：

```powershell
python .\app\orchestrator_v3.py
```

输出：

```text
run-output/gopay_midtrans_url.txt
```

## Docker

镜像构建不会复制本地 `data/` 抓包文件；如容器运行需要这些输入，请用挂载方式提供。

```powershell
cd .\app
docker compose up -d --build
```

停止：

```powershell
docker compose down
```

## 注意

- 本包不含账号 token、抓包请求体、代理账号密码。
- 如果迁移到新机器，需要自行补齐 `access_token.txt` 和 `data/` 下的本地运行输入。
- 不要把真实 token、代理密码、刷新 URL 写回代码或提交到 Git。
