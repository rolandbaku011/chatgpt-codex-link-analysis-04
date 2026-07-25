# 项目总说明

这份docs是当前项目入口说明。其他历史报告只作为背景，先看这里。

## 1. 当前项目是不是一个整体

是。现在项目已经整理成一个整体，根目录只保留四类内容：

```text
原始源码/
├── app/      代码、前端、Docker、运行必需输入
├── docs/          所有说明和历史报告
├── run-output/      本地运行产生的日志和结果
└── .gitignore
```

当前 Git 已提交到：

```text
b2c6248 chore: 二次整理项目结构
```

## 2. 哪些文件是必须保留的

必须保留：

```text
app/app.py
app/orchestrator_v3.py
app/stripe_fingerprint.py
app/public/index.html
app/requirements.txt
app/Dockerfile
app/docker-compose.yml
app/.dockerignore
app/access_token.txt
app/data/confirm_body.txt
app/data/paypal_confirm_post.txt
```

说明：

- `app.py`：FastAPI 后端，也是前端接口入口。
- `public/index.html`：前端页面。
- `orchestrator_v3.py`：GoPay CLI 跑通链路。
- `stripe_fingerprint.py`：复用 Stripe 指纹字段。
- `access_token.txt`：本地账号 token，不进 Git。
- `data/*.txt`：本地抓包请求体，不进 Git。

## 3. 哪些是run-output，不是核心代码

这些放在 `run-output/`，可以保留作复盘，但不是项目源码：

```text
run-output/gopay_midtrans_url.txt
run-output/orchestrator_v3_run.log
run-output/first_confirm_response.json
run-output/cs_after_approve.json
run-output/intent_get_response.json
run-output/success_links/
```

说明：

- `gopay_midtrans_url.txt`：最近一次 GoPay/Midtrans 链结果。
- `*.json`：关键响应 dump，方便继续分析。
- `success_links/`：历史成功链接记录。

## 4. 已经删掉的内容

已经清理掉旧的散乱研究目录和临时文件：

```text
run-logs/
run-logs/debug/
run-logs/stripe_reverse/
旧 BitBrowser 脚本
旧 PayPal sweep 脚本
历史抓包散文件
旧状态文件
```

这些没有作为当前主项目入口保留。

## 5. 前端现在包含什么

前端路径：

```text
app/public/index.html
```

当前前端已经有：

- Access Token 输入框
- 链类型选择：
  - 普通 hosted
  - PP 链提取
  - GoPay 链提取
- 地区选择
- 前段代理地区
- 后段代理地区
- 代理链测试
- 后台任务启动
- 任务进度轮询
- 结果展示、复制、打开

前端实际调用的接口：

```text
GET  /
GET  /api/health
POST /api/proxy-chain-test
POST /api/long-link/start
GET  /api/long-link/jobs/{job_id}
POST /api/long-link
```

## 6. 后面研究出来但还没有进前端的东西

这些目前没有单独做成前端按钮或页面：

- 0 元 PayPal 专项debug入口
- 手动粘贴 `pay...` 后链继续跑的入口
- 手机号/账号切换 UI
- 单独协议重放按钮
- 手动粘贴 `confirm_body` / `paypal_confirm_post` 的 UI
- run-output JSON 查看器
- PayPal PM / BA approve 单步debug面板
- GoPay/Midtrans 单步debug面板

也就是说：现在前端是“统一一键跑后端自动流程”，不是“把所有研究工具都做成可视化debug台”。

## 7. 当前确认可用的链路

### 7.1 FastAPI + 前端

已验证：

- 后端可启动。
- `/` 前端页面返回 200。
- `/public/index.html` 返回 200。
- `/api/health` 返回正常。
- 前端引用的主要 API 存在。

启动：

```powershell
cd "F:\C++\本地长链生成邮箱修复\原始源码\app"
python -m uvicorn app:app --host 127.0.0.1 --port 8788 --no-access-log
```

打开：

```text
http://127.0.0.1:8788
```

不要直接双击打开 HTML，必须通过后端服务访问。

### 7.2 GoPay CLI

已验证：

- `orchestrator_v3.py` 可运行。
- 会输出 Midtrans 链到 `run-output/gopay_midtrans_url.txt`。

运行：

```powershell
cd "F:\C++\本地长链生成邮箱修复\原始源码"
python .\app\orchestrator_v3.py
```

查看结果：

```powershell
Get-Content .\run-output\gopay_midtrans_url.txt
```

## 8. 当前结论

### GoPay

当前可用方向是 GoPay 非 0 元长链：

```text
ChatGPT checkout -> Stripe confirm -> GoPay/Midtrans redirect
```

结果形态：

```text
https://app.midtrans.com/snap/v4/redirection/{uuid}
```

### PayPal 0 元

当前结论：

- UI 点击路径不稳定，且会卡在同一步。
- 仅靠客户端侧直接拿后续 PayPal BA 链不可靠。
- 后端已有多策略 PayPal provider 尝试逻辑，但没有确认成稳定可用链路。
- 后续如果继续搞，建议走协议/接口debug，不建议继续纯 UI 点。

## 9. 后续建议怎么做

下一步建议做一个“高级debug模式”，不要把零散脚本继续堆根目录。

建议新增前端区域：

```text
高级debug模式
├── 粘贴 pay... 后链
├── 粘贴 confirm body
├── 粘贴 paypal confirm post
├── 单步执行 PayPal PM
├── 单步执行 BA approve 提取
├── 单步执行 GoPay/Midtrans
└── 查看每一步响应摘要
```

对应后端可以新增这些 API：

```text
POST /api/debug/paypal/confirm
POST /api/debug/paypal/ba-approve
POST /api/debug/gopay/confirm
POST /api/debug/stripe/resolve-redirect
GET  /api/debug/runs/{id}
```

这样后面研究协议时，所有东西都能在一个前端里跑，不用再散落成很多脚本和日志。

## 10. Git 和忽略规则

已入 Git：

- 生产代码
- 前端页面
- Docker 配置
- docs

不会入 Git：

- `app/access_token.txt`
- `app/data/*.txt`
- `run-output/`

原因：

- token 和抓包内容是本地私密输入。
- run-output是每次运行生成的产物。

## 11. 代理配置说明

代码里不再内置代理账号、密码和刷新 URL。需要代理时通过环境变量或前端页面输入：

- `OPENAI_PAY_DEFAULT_PROXY`：默认前段代理。
- `OPENAI_PAY_PROVIDER_PROXY`：PayPal provider 阶段代理。
- `OPENAI_PAY_GOPAY_PROVIDER_PROXY`：GoPay provider/二次 confirm 阶段代理。
- `OPENAI_PAY_711_REFRESH_URLS`：可选 JSON 字符串，用于运行时注入代理刷新 URL。

打包交付时不会包含真实代理信息。

## 12. 最短使用流程

如果只是打开前端：

```powershell
cd "F:\C++\本地长链生成邮箱修复\原始源码\app"
python -m uvicorn app:app --host 127.0.0.1 --port 8788 --no-access-log
```

浏览器打开：

```text
http://127.0.0.1:8788
```

如果只是跑 GoPay CLI：

```powershell
cd "F:\C++\本地长链生成邮箱修复\原始源码"
python .\app\orchestrator_v3.py
```

结果看：

```text
run-output/gopay_midtrans_url.txt
```
