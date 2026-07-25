# OpenAI Pay Long Link

Standalone tool for generating OpenAI payment long links from a ChatGPT access token.

当前整理后结构：
- `app/`：生产代码、FastAPI、CLI、Docker 配置、fingerprint 数据和本地 token
- `run-output/`：最近一次 CLI 输出、run-logs和关键响应 dump
- `docs/`：项目说明与历史报告

## Run

```powershell
cd openai_pay_long_link\app
py -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app:app --host 127.0.0.1 --port 8788
```

Open:

```text
http://127.0.0.1:8788
```

## GoPay CLI PoC

After placing a valid ChatGPT access token in `app\access_token.txt`, run from the project root:

```powershell
python .\app\orchestrator_v3.py
```

The latest Midtrans URL is written to `run-output\gopay_midtrans_url.txt`.

## Docker

```bash
cd openai_pay_long_link\app
docker compose up -d --build
```

The image creates an empty `data/` directory and does not copy local capture
files into the image. Mount or provide local runtime inputs separately when
needed.

Open:

```text
http://127.0.0.1:8788
```

Stop:

```bash
docker compose down
```

The server no longer ships with a built-in proxy. Provide outbound proxies at
deploy time with `OPENAI_PAY_DEFAULT_PROXY`, `OPENAI_PAY_PROVIDER_PROXY`, and
`OPENAI_PAY_GOPAY_PROVIDER_PROXY`, or submit them from the page. Leave the
values empty to use direct outbound network.

PayPal provider extraction keeps the same `cs_live_*` checkout session and
retries the provider stage up to `OPENAI_PAY_PAYPAL_PROVIDER_ATTEMPTS`
(default `6`) times. Each retry refreshes Stripe init, creates a new PayPal
payment method, confirms it through the provider proxy, switches approval/poll
back to the checkout proxy, and retries when `setup_intent.last_setup_error`
or redirect resolution timeout appears.

## API

```http
POST /api/long-link
Content-Type: application/json

{
  "accessToken": "eyJ...",
  "proxy": "",
  "checkout_proxy_region": "JP",
  "provider_proxy_region": "US",
  "billing_country": "US",
  "payment_locale": "en",
  "stripe_publishable_key": ""
}
```

`checkout_proxy_region` controls the pre-checkout proxy region. `provider_proxy_region`
controls the post-checkout provider stage; use `same` to keep using the
pre-checkout proxy. If both are omitted, the source defaults are used.

The server creates a ChatGPT checkout, calls:

```text
https://api.stripe.com/v1/payment_pages/{cs_id}/init
```

Then it reads `stripe_hosted_url` and changes:

```text
https://checkout.stripe.com -> https://pay.openai.com
```

## Link Types

- `hosted`: normal payment long link, defaults to `US/USD`; country remains selectable.
- `paypal`: PP redirect extraction, checkout locked to `US/USD`, uses a Japan billing address.
- `gopay`: GoPay redirect extraction, checkout locked to `ID/IDR`, uses an Indonesia billing address. Accounts with active USD checkout/subscription state may be blocked by Stripe from creating an IDR checkout.

For `paypal` and `gopay`, if Stripe provider redirect extraction fails but the
hosted checkout URL exists, the API falls back to the hosted long link and
returns `fallback: true` plus `provider_error`.

## API response

The app returns the long-link result directly from:

```http
POST /api/long-link
Content-Type: application/json
```

The UI displays the returned link on the page and provides jump/copy buttons.
It does not create success JSON files.
