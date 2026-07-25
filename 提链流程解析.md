chatgpt-codex提链附带解析 可以用作参考 upi提链 印度 韩国等方式的一个参考

<!-- CONTACT-INFO-START -->
- [点击链接加入群聊【AI大模型交流群】](https://qm.qq.com/q/vQNgELRi2Q)
- 群号：`1056903023`
- <img src="assets/ai-model-qq-group-qrcode.jpg" alt="AI大模型交流群 QQ 群二维码" width="360">

AI 圈子高搜索词：Codex、ChatGPT API、OpenAI API、GPT-5.6、自定义网关、OpenAI-compatible API、模型列表、API 模式、桌面应用
<!-- CONTACT-INFO-END -->

> 说明：本文使用 [mengyp2022-droid/gpthel-](https://github.com/mengyp2022-droid/gpthel-) 开源项目进行解析，重点梳理其提链流程、核心逻辑、获取方式与实践路径。

---
# 提链流程解析：核心逻辑、获取方式与实践步骤

## 1. 文档目的

本文解析当前项目里的“提链”流程，也就是从一个已有授权 Token 出发，通过后端编排 ChatGPT checkout、Stripe 初始化、Provider 支付方式创建、confirm、approve、redirect 解析，最终得到可打开的支付长链或第三方 Provider 跳转链接。

本文基于当前代码实现编写，重点说明：

- 提链整体思路是什么。
- 后端按什么顺序执行。
- 每一步拿到什么关键字段。
- hosted / iDEAL / GoPay / PayPal 的差异在哪里。
- 前端和接口如何实际调用。
- 运行实践时需要准备哪些输入。
- 常见失败点如何定位。

涉及真实凭证的位置统一用占位符表示：

```text
ACCESS_TOKEN
PROXY
CS_ID
PM_ID
STRIPE_PK
PROVIDER_URL
LONG_URL
JOB_ID
```

---

## 2. 项目里的提链是什么

当前项目的提链，本质上是把 OpenAI / ChatGPT 支付 checkout 流程拆成后端可编排的协议调用：

```text
Access Token
  -> ChatGPT 创建 checkout session
  -> Stripe payment page init
  -> 得到 Stripe hosted URL
  -> 转换成 pay.openai.com 长链
  -> 按链类型决定是否继续提取 Provider redirect
  -> 输出 long_url
  -> 前端生成二维码、复制、打开
```

如果只是 `hosted`，拿到 Stripe hosted URL 并转换成 `pay.openai.com` 形式即可。

如果是 `ideal`、`gopay`、`paypal`，后端会继续创建对应 Provider 的 payment method，再调用 Stripe confirm 和 ChatGPT approve / poll，最后解析外部 Provider 跳转链接。

---

## 3. 代码入口

### 3.1 前端入口

```text
app/public/index.html
app/public/app.js
```

前端负责：

- 输入 Access Token 或 session JSON。
- 选择链路类型和地区。
- 设置代理链路。
- 发起后台提链任务。
- 轮询任务状态。
- 展示 long_url、二维码、执行日志。

当前前端页面偏向 `iDEAL`，`linkType` 下拉框被锁定为：

```text
iDEAL link (NL → NL)
```

### 3.2 后端入口

```text
app/app.py
```

主要接口：

```http
GET  /
GET  /api/health
POST /api/proxy-chain-test
POST /api/long-link
POST /api/long-link/start
GET  /api/long-link/jobs/{job_id}
GET  /api/long-link/jobs/{job_id}/diagnostics
POST /api/qr
```

### 3.3 CLI 入口

```text
app/orchestrator_v3.py
```

这个文件是 GoPay 专项 CLI 流程，使用本地 `access_token.txt` 和 `data/confirm_body.txt` 跑一条独立的 GoPay/Midtrans 链路。

---

## 4. 总体流程图

```mermaid
flowchart TD
    A["前端输入 ACCESS_TOKEN / 代理 / 链类型"] --> B["POST /api/long-link/start"]
    B --> C["创建后台 JOB_ID"]
    C --> D["prepare_request_proxy: 准备前段代理"]
    D --> E["build_chatgpt_session: 构造 ChatGPT 会话"]
    E --> F["create_checkout: 创建 ChatGPT checkout"]
    F --> G["得到 CS_ID / currency / processor_entity"]
    G --> H["stripe_init: 初始化 Stripe payment page"]
    H --> I["得到 stripe_hosted_url / init_checksum / config_id"]
    I --> J{"链类型"}
    J -->|"hosted"| K["转换 pay.openai.com 长链"]
    J -->|"ideal/gopay/paypal"| L["切换 provider 代理"]
    L --> M["创建 payment_method"]
    M --> N["Stripe confirm"]
    N --> O["ChatGPT approve / Stripe poll"]
    O --> P["解析 Provider redirect"]
    K --> Q["返回 LongLinkResponse"]
    P --> Q
    Q --> R["前端展示链接和二维码"]
```

---

## 5. 第一步：前端提交提链任务

前端点击“提取 iDEAL 链”后，调用：

```http
POST /api/long-link/start
Content-Type: application/json
```

典型请求体结构：

```json
{
  "accessToken": "ACCESS_TOKEN",
  "proxy": "PROXY",
  "stripePublishableKey": "",
  "billingCountry": "NL",
  "checkoutUiMode": "hosted",
  "paymentLocale": "auto",
  "linkType": "ideal",
  "checkoutProxyRegion": "JP",
  "providerProxyRegion": "NL",
  "proxyChainStrategy": "JP_NL",
  "approveProxyRegion": "",
  "diagnosticEnabled": false,
  "clientFingerprint": "chrome",
  "deviceId": "",
  "userAgent": ""
}
```

后端返回：

```json
{
  "job_id": "JOB_ID"
}
```

前端随后轮询：

```http
GET /api/long-link/jobs/JOB_ID
```

直到状态为：

```text
done  -> 成功
error -> 失败
```

---

## 6. 第二步：准备代理与请求上下文

核心函数：

```text
prepare_request_proxy(req)
prepare_attempt_proxy(req, original_proxy)
proxy_with_fresh_sid(proxy)
proxy_with_region_override(proxy, region)
ensure_proxy_region(proxy, expected_region, stage, steps)
```

这一步做三件事：

1. 判断用户是否输入了代理。
2. 如果没输入，就读取环境变量里的默认代理。
3. 根据前段地区、后段地区、approve 地区生成不同阶段使用的代理。

相关环境变量：

```text
OPENAI_PAY_DEFAULT_PROXY
OPENAI_PAY_PROVIDER_PROXY
OPENAI_PAY_GOPAY_PROVIDER_PROXY
OPENAI_PAY_711_REFRESH_URLS
```

代理链路的业务含义：

```text
checkout_proxy_region：创建 ChatGPT checkout 阶段使用的出口地区
provider_proxy_region：Stripe provider / confirm 阶段使用的出口地区
approve_proxy_region：ChatGPT approve / poll 阶段使用的出口地区
```

对 iDEAL 来说，前端默认倾向：

```text
JP -> NL
或
NL -> NL
```

也就是前段 checkout 使用一个地区，Provider 阶段切到荷兰出口。

---

## 7. 第三步：构造 ChatGPT 会话

核心函数：

```text
build_chatgpt_session(req)
```

输入：

```text
ACCESS_TOKEN
PROXY
User-Agent
Device ID
Accept-Language
client fingerprint
```

主要逻辑：

1. 从前端输入中提取 JWT Token。
2. 支持纯 JWT，也支持从 session JSON 中查找：

```text
accessToken
access_token
token
```

3. 构造 ChatGPT 请求头：

```text
Authorization: Bearer ACCESS_TOKEN
Origin: https://chatgpt.com
Referer: https://chatgpt.com/
oai-device-id: DEVICE_ID
oai-language: LOCALE
Cookie: oai-did=DEVICE_ID
User-Agent: USER_AGENT
```

4. 将代理设置到请求 session。

这一步成功后，后端就有一个能代表该 Token 发起 ChatGPT 支付请求的 session。

---

## 8. 第四步：创建 ChatGPT checkout

核心函数：

```text
create_checkout(req, chatgpt_session)
```

请求目标：

```text
https://chatgpt.com/backend-api/payments/checkout
```

请求体核心字段：

```json
{
  "entry_point": "all_plans_pricing_modal",
  "plan_name": "chatgptplusplan",
  "billing_details": {
    "country": "NL",
    "currency": "EUR"
  },
  "promo_campaign": {
    "promo_campaign_id": "plus-1-month-free",
    "is_coupon_from_query_param": false
  },
  "checkout_ui_mode": "hosted"
}
```

不同链类型的差异：

| 链类型 | plan_name | billing country | currency | 说明 |
|---|---|---:|---:|---|
| hosted | chatgptplusplan | 用户选择 | 国家映射币种 | 只取 hosted 长链 |
| ideal | chatgptplusplan | NL | EUR | 后续走 iDEAL Provider |
| paypal | chatgptplusplan | US/JP 策略 | USD 等 | 后续走 PayPal Provider |
| gopay | chatgptgoplan | ID | IDR | 后续走 GoPay/Midtrans |

成功响应里重点提取：

```text
checkout_session_id -> CS_ID
processor_entity
billing_country
currency
publishable_key
```

其中 `CS_ID` 是后面所有 Stripe payment page 请求的核心 ID。

---

## 9. 第五步：Stripe init

核心函数：

```text
stripe_init(cs_id, req, proxy_override="")
```

请求目标：

```text
https://api.stripe.com/v1/payment_pages/CS_ID/init
```

核心请求字段：

```text
browser_locale
browser_timezone
elements_session_client[client_betas][0]
elements_session_client[client_betas][1]
elements_session_client[elements_init_source]
elements_session_client[referrer_host]
elements_session_client[stripe_js_id]
elements_session_client[locale]
key
_stripe_version
```

成功后重点拿：

```text
stripe_hosted_url
init_checksum
config_id
currency
total_summary.due
ordered_payment_method_types
```

其中：

- `stripe_hosted_url` 用于生成 hosted 长链。
- `init_checksum` 和 `config_id` 用于后续 payment method / confirm。
- `total_summary.due` 用于金额策略判断。

hosted 长链转换逻辑：

```text
https://checkout.stripe.com/...
替换为
https://pay.openai.com/...
```

对应函数：

```text
to_openai_pay_url(stripe_hosted_url)
```

---

## 10. 第六步：金额策略判断

核心函数：

```text
expected_amount(init_payload)
is_acceptable_low_amount(value)
amount_policy_text(value)
```

默认阈值：

```text
OPENAI_PAY_MAX_ACCEPTABLE_MINOR_AMOUNT=50
```

也就是后端认为金额 minor unit 小于等于 50 才继续 Provider 提取。

对 `ideal` 和 `gopay`，如果金额超过阈值，后端会丢弃当前 `CS_ID`，重新创建 checkout，再重新 Stripe init。

流程是：

```text
init_payload -> expected_amount -> 超过阈值 -> 换 sid / 重建 checkout -> 重新 init
```

如果重试后仍超过阈值，任务会以错误结束。

---

## 11. 第七步：Provider payment method 创建

当链类型是：

```text
ideal
gopay
paypal
```

后端会进入 Provider 提取流程。

核心函数：

```text
create_provider_link(...)
stripe_create_payment_method(...)
billing_for_link_type(...)
```

这一步会根据链类型生成不同 billing 信息：

```text
ideal  -> 荷兰账单信息
paypal -> 日本或美国账单信息
gopay  -> 印尼账单信息
```

然后请求 Stripe 创建 payment method。

关键输出：

```text
PM_ID
```

对 iDEAL 来说，payment method 类型为：

```text
ideal
```

对 GoPay：

```text
gopay
```

对 PayPal：

```text
paypal
```

---

## 12. 第八步：Stripe confirm

核心函数：

```text
stripe_confirm(...)
```

这一步把 `CS_ID`、`PM_ID`、`init_checksum`、`return_url`、Stripe key 等字段组合起来，提交给 Stripe payment page confirm 接口。

抽象流程：

```text
CS_ID + PM_ID + init_checksum + return_url + STRIPE_PK
  -> Stripe confirm
  -> submission_attempt / payment_intent / setup_intent / redirect 信息
```

confirm 成功后，不同链类型会有不同后续：

- iDEAL：重点找银行/Provider redirect。
- GoPay：重点找 Midtrans redirect。
- PayPal：重点找 PayPal approve / billing agreement 链路。

---

## 13. 第九步：ChatGPT approve 与 Stripe poll

核心函数：

```text
chatgpt_approve(...)
chatgpt_approve_with_retries(...)
redirect_url_after_confirm(...)
stripe_payment_page_redirect_url(...)
```

这一步的目标是让 ChatGPT 侧确认当前 checkout，并让 Stripe payment page 状态推进到可解析 redirect 的阶段。

抽象流程：

```text
Stripe confirm 返回 submission_attempt
  -> ChatGPT /backend-api/payments/checkout/approve
  -> Stripe poll payment_pages/CS_ID
  -> 找 payment_intent / setup_intent / next_action.redirect_to_url
```

关键字段：

```text
processor_entity
checkout_session_id
payment_intent
setup_intent
next_action.redirect_to_url.url
```

如果返回结构里直接有 redirect，后端会直接提取。

如果没有，后端会继续 poll 或按链类型执行重试策略。

---

## 14. 第十步：解析 Provider redirect

核心函数：

```text
extract_redirect_to_url(payload)
resolve_external_redirect(stripe, stripe_redirect_url, preferred_hosts, req)
```

这一步负责把 Stripe 的中间跳转链接解析成最终 Provider 链接。

返回结果结构：

```json
{
  "payment_method_id": "PM_ID",
  "stripe_redirect_url": "STRIPE_REDIRECT_URL",
  "provider_redirect_url": "PROVIDER_URL",
  "long_url": "PROVIDER_URL"
}
```

如果 Provider 链路解析失败，但 hosted 长链已经存在，部分链类型会回退到 hosted 长链。

当前逻辑里：

- `gopay` 可回退 hosted。
- `paypal` / `ideal` Provider 提取失败会返回错误。
- `hosted` 本身只需要 hosted 长链。

---

## 15. 最终响应结构

成功时后端返回 `LongLinkResponse`：

```json
{
  "ok": true,
  "cs_id": "CS_ID",
  "processor_entity": "openai_llc",
  "billing_country": "NL",
  "currency": "EUR",
  "payment_locale": "nl-NL",
  "link_type": "ideal",
  "payment_method_type": "ideal",
  "payment_method_id": "PM_ID",
  "stripe_redirect_url": "STRIPE_REDIRECT_URL",
  "provider_redirect_url": "PROVIDER_URL",
  "fallback": false,
  "provider_error": "",
  "stripe_hosted_url": "STRIPE_HOSTED_URL",
  "long_url": "LONG_URL",
  "amount": "0",
  "amount_display": "€0.00",
  "cs_count": 1,
  "steps": []
}
```

前端拿到 `long_url` 后，会继续调用：

```http
POST /api/qr
```

生成二维码图片。

---

## 16. 实践方式一：通过前端跑

启动服务：

```powershell
cd .\app
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python -m uvicorn app:app --host 127.0.0.1 --port 8788 --no-access-log
```

浏览器打开：

```text
http://127.0.0.1:8788
```

页面操作：

1. 粘贴 `ACCESS_TOKEN`。
2. 设置代理或选择代理链路。
3. 点击“测试代理”。
4. 点击“提取 iDEAL 链”。
5. 等待任务日志完成。
6. 复制 long_url 或下载二维码。

---

## 17. 实践方式二：直接调用 API

### 17.1 启动任务

```powershell
$body = @{
  accessToken = "ACCESS_TOKEN"
  proxy = "PROXY"
  billingCountry = "NL"
  checkoutUiMode = "hosted"
  paymentLocale = "auto"
  linkType = "ideal"
  checkoutProxyRegion = "JP"
  providerProxyRegion = "NL"
  proxyChainStrategy = "JP_NL"
  diagnosticEnabled = $false
  clientFingerprint = "chrome"
} | ConvertTo-Json

Invoke-RestMethod `
  -Method Post `
  -Uri "http://127.0.0.1:8788/api/long-link/start" `
  -ContentType "application/json" `
  -Body $body
```

返回：

```json
{
  "job_id": "JOB_ID"
}
```

### 17.2 轮询任务

```powershell
Invoke-RestMethod "http://127.0.0.1:8788/api/long-link/jobs/JOB_ID"
```

关注字段：

```text
status
steps
result.long_url
result.provider_redirect_url
result.stripe_hosted_url
error
```

### 17.3 下载诊断

如果启动时打开：

```json
{
  "diagnosticEnabled": true
}
```

任务结束后可访问：

```text
/api/long-link/jobs/JOB_ID/diagnostics
```

诊断内容会被写到：

```text
app/run-output/diagnostics/JOB_ID.json
```

---

## 18. 实践方式三：GoPay CLI

GoPay CLI 是独立脚本：

```text
app/orchestrator_v3.py
```

需要准备：

```text
app/access_token.txt
app/data/confirm_body.txt
OPENAI_PAY_GOPAY_PROVIDER_PROXY
```

运行：

```powershell
python .\app\orchestrator_v3.py
```

输出：

```text
run-output/gopay_midtrans_url.txt
```

这条 CLI 链路更偏向协议重放验证，和前端统一任务接口不是同一个入口。

---

## 19. 关键失败点

### 19.1 Access Token 识别失败

发生位置：

```text
build_chatgpt_session(req)
```

表现：

```text
Access Token 未识别
Access Token 包含非 Header 字符
```

处理思路：

- 粘贴纯 JWT。
- 或粘贴包含 `accessToken` / `access_token` / `token` 的 JSON。
- 避免复制多余换行、中文标点、Bearer 前后异常字符。

### 19.2 checkout 创建失败

发生位置：

```text
create_checkout(req, chatgpt_session)
```

常见原因：

- Token 过期。
- Token 账号状态异常。
- 出口代理地区不匹配。
- ChatGPT 支付接口返回结构变化。

### 19.3 Stripe init 没有 hosted URL

发生位置：

```text
stripe_init(cs_id, req)
```

表现：

```text
stripe init response missing stripe_hosted_url
```

处理思路：

- 看 `init_payload` 返回 key。
- 开启 diagnostics 保存完整脱敏响应。
- 检查 `CS_ID` 是否有效。
- 检查 Stripe publishable key 是否来自 checkout 响应。

### 19.4 金额策略失败

发生位置：

```text
is_acceptable_low_amount(expected_amount(init_payload))
```

表现：

```text
amount policy failed after retries
```

处理思路：

- 检查 `total_summary.due`。
- 检查账号当前订阅/优惠状态。
- 检查地区、币种和 promo 是否符合预期。
- 根据业务策略调整 `OPENAI_PAY_MAX_ACCEPTABLE_MINOR_AMOUNT`。

### 19.5 Provider 提取失败

发生位置：

```text
create_provider_link(...)
redirect_url_after_confirm(...)
resolve_external_redirect(...)
```

表现：

```text
Provider 提取失败
provider redirect 提取失败
checkout_not_active_session
blocked
schema_changed
```

处理思路：

- 开启 diagnostics。
- 检查 provider 阶段代理是否符合地区要求。
- 检查 confirm 返回中是否有 `payment_intent`、`setup_intent`、`next_action`。
- 检查 ChatGPT approve 是否返回 approved。
- 对 PayPal 重点检查 BA approve URL。
- 对 GoPay 重点检查 Midtrans redirect。
- 对 iDEAL 重点检查 Provider redirect 是否存在。

---

## 20. 关键配置

### 20.1 依赖

```text
fastapi
uvicorn
requests
curl_cffi
pydantic
websockets
qrcode[pil]
cryptography
```

### 20.2 环境变量

```text
OPENAI_PAY_DEFAULT_PROXY
OPENAI_PAY_PROVIDER_PROXY
OPENAI_PAY_GOPAY_PROVIDER_PROXY
OPENAI_PAY_711_REFRESH_URLS
OPENAI_PAY_PAYPAL_PROVIDER_ATTEMPTS
OPENAI_PAY_PROXY_REGION_CHECK_ATTEMPTS
OPENAI_PAY_CHECKOUT_ATTEMPTS
OPENAI_PAY_STRIPE_INIT_ATTEMPTS
OPENAI_PAY_MAX_ACCEPTABLE_MINOR_AMOUNT
MAIL_POOL_DB
ACCOUNT_POOL_DB
MAIL_POOL_SECRET_KEY
```

### 20.3 本地数据文件

```text
app/data/mail_pool.db
app/data/mail_pool.key
app/data/mail_pool.account_pool.key
app/access_token.txt
app/data/confirm_body.txt
app/data/paypal_confirm_post.txt
app/run-output/diagnostics/*.json
```

---

## 21. 当前实现里的重点注意事项

### 21.1 后端能力多于当前前端 UI

后端保留了 hosted / PayPal / GoPay / iDEAL 多链路逻辑；当前前端主要锁定 iDEAL。后续如果要恢复多链路 UI，需要同步前端选项、默认地区、代理策略和文档。

### 21.2 Dockerfile 需要同步后端模块

当前 `Dockerfile` 只复制：

```text
app.py
stripe_fingerprint.py
public/
```

但 `app.py` 运行时还依赖：

```text
account_pool.py
mail_pool.py
```

因此容器部署前要把这些模块纳入镜像。

### 21.3 敏感接口要做访问控制

项目里有账号池、邮箱池、Token 读取、验证码读取等接口。如果部署在服务器，应把服务限制在内网、反代鉴权或本机访问范围内。

### 21.4 任务状态保存在内存中

`/api/long-link/start` 创建的任务存在进程内存：

```text
LONG_LINK_JOBS
```

服务重启后任务状态会清空。长期运行或多人使用时，可以考虑落库。

---

## 22. 一句话总结

这个项目的提链思路是：用 Access Token 创建 ChatGPT 支付 checkout，拿到 Stripe payment page，先生成 hosted 长链；如果是 iDEAL / GoPay / PayPal，再继续创建对应 Provider 的 payment method，通过 Stripe confirm 和 ChatGPT approve 推进状态，最终从 Stripe 或 Provider 响应中解析出可打开的外部支付跳转链接。


