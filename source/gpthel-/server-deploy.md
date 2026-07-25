# 服务器部署说明

本部署方式保留源码里的原始域名：

- `https://chatgpt.com`
- `https://api.stripe.com`
- `https://checkout.stripe.com`
- `https://pay.openai.com`
- `https://www.paypal.com`

这些域名在服务器上应由你自己的 DNS、hosts、Clash、Nginx、iptables 或其他反代方案解析到自有项目，不需要把代码改成 `127.0.0.1`。

## 1. 上传目录

把整个项目上传到服务器，例如：

```bash
/opt/openai-pay-long-link
```

核心运行目录是：

```bash
/opt/openai-pay-long-link/app
```

## 2. 准备域名反代

在服务器上确认这些域名已经指向你的自有服务：

```bash
curl -vk https://chatgpt.com/backend-api/payments/checkout
curl -vk https://api.stripe.com/v1/payment_pages/test/init
```

`/backend-api/payments/checkout` 是 POST API，GET 返回非业务内容不一定代表失败；关键是运行时 POST 应返回 JSON，而不是 HTML 默认页。

## 3. 配置环境变量

可选环境变量：

```bash
export OPENAI_PAY_DEFAULT_PROXY=""
export OPENAI_PAY_PROVIDER_PROXY=""
export OPENAI_PAY_GOPAY_PROVIDER_PROXY=""
```

如果 checkout 阶段必须命中服务器本地的 `chatgpt.com` 反代，不要把远端住宅代理设置成 `OPENAI_PAY_DEFAULT_PROXY`，否则请求会从远端代理侧解析域名，绕过服务器本地反代。

如只想 Provider 阶段走代理，设置：

```bash
export OPENAI_PAY_PROVIDER_PROXY="http://USER:PASS@HOST:PORT"
```

## 4. Docker Compose 启动

进入运行目录：

```bash
cd /opt/openai-pay-long-link/app
```

启动：

```bash
docker compose up -d --build
```

查看日志：

```bash
docker logs -f openai-pay-long-link
```

停止：

```bash
docker compose down
```

## 5. data 目录

`docker-compose.yml` 已挂载：

```yaml
./data:/app/data
```

所以如果运行需要 `confirm_body.txt`、`paypal_confirm_post.txt` 等本地输入文件，放到：

```bash
app/data/
```

容器内会自动看到：

```bash
/app/data/
```

## 6. 访问

服务默认监听：

```text
http://服务器IP:8788
```

如果只允许本机访问，可在服务器防火墙限制 8788，或在前面挂 Nginx。
