# 项目整理说明（已执行）

> 二次整理说明：本文记录的是第一轮从 `run-logs/` 迁出生产文件的过程。当前最终结构以 `docs/项目总README.md` 为准：生产代码在 `app/`，运行产物在 `run-output/`，旧 `run-logs/` 已清理。
>
> 状态：**已执行**。执行时间：2026-06-18 11:30 左右。
>
> 编写时间：2026-06-18
>
> 整理目标：把**生产用代码 + 必需数据 + 凭证**移出 `run-logs/`，让 `run-logs/` 只剩日志/debug/历史产物。同时把代码里硬编码的路径同步修改，确保整理后 `python orchestrator_v3.py` 仍能一行命令端到端拿到 midtrans URL。
>
> 执行前备份：`C:\Users\ADMINI~1\AppData\Local\Temp\openai_pay_backup_20260618_113030`
>
> 执行后回归：`import app` 通过、`stripe_fingerprint` 两类 capture 均可读、`python orchestrator_v3.py` 退出码 0，已写入 `run-logs/gopay_midtrans_url.txt`。

---

## 0. 执行结果与补充修正

### 0.1 实际整理结果

- 根目录新增：`orchestrator_v3.py`、`access_token.txt`、`data/`
- `data/`：`confirm_body.txt`、`paypal_confirm_post.txt`
- `run-logs/` 顶层：12 个文件 + `stripe_reverse/` + `debug/`
- `run-logs/debug/`：42 个历史脚本/抓包/响应/截图/日志文件
- 已清理：根目录 `__pycache__/`、`run-logs/__pycache__/`

### 0.2 原方案补齐点

原方案主体可执行，但执行前发现并已补齐这些缺口：

1. `Dockerfile` 原来只 `COPY app.py`，但 `app.py` 已 `import stripe_fingerprint`，Docker 镜像会启动失败；已补 `COPY stripe_fingerprint.py .` 和 `COPY data ./data`。
2. `.gitignore` 原来只忽略 `run-logs/access_token.txt` 和旧抓包路径；已补根目录 `access_token.txt`、`data/confirm_body*.txt`、`data/paypal_confirm_post*.txt`。
3. 当前目录没有 `.git/`，原文里的 `git checkout -- ...` 回滚不适用；本次先做了 Temp 备份。
4. 原文写“顶层 41 个文件”偏旧；执行前实测 `run-logs/` 顶层为 58 个文件 + 2 个目录，`stripe_reverse/` 内 43 个文件。
5. `stripe_fingerprint.py` 已改为优先读 `data/`，兼容旧 `run-logs/`。
6. `orchestrator_v3.py` 已迁到根目录，`ROOT` 和 `CONFIRM_BODY_PATH` / `TOKEN_PATH` 已同步到新结构。

---

## 一、整理前的现状（问题描述）

### 1.1 根目录混杂度低（OK，无需大动）
```
原始源码/
├── app.py                   FastAPI 主应用（2302 行 / 95KB）
├── stripe_fingerprint.py    反爬复用模块（5.2KB，2026-06-18 新写）
├── Dockerfile / docker-compose.yml / requirements.txt / README.md / .gitignore / .dockerignore
├── public/                  前端静态资源
├── success_links/           生成的成功长链归档
├── __pycache__/             Python 编译缓存
└── run-logs/                ← 问题在这里
```

### 1.2 `run-logs/` 整理前 58 个顶层文件 + 子目录 — 严重混杂

- **顶层 58 个文件**包含：生产 PoC 代码、debug脚本、抓包样本、运行结果 JSON/log、状态/凭证、截图、docs
- **子目录 `stripe_reverse/`** 38 个文件：stripe.js v3 原始 raw 源码（反向材料）+ 大量实验脚本（_replay_test / _gopay_pure_python / _paypal_zero_dollar_v2 / _si_to_pi_injection 等）+ 实验产物 JSON/log

### 1.3 依赖关系摸底（决定哪些能移动、移到哪）

执行 grep 后已确认：
- `app.py` **只 import** `stripe_fingerprint`，不依赖 `run-logs/` 任何文件
- `orchestrator_v3.py` 依赖 `app` + 硬编码 7 个 `run-logs/*` 路径（fingerprint capture / token / 输出 log / dump JSON）
- 其它 `orchestrator_paypal.py` / `orchestrator_zero_gopay.py` / `_attack_*.py` / `_helper_*.py` / `_d2_*.py` / `paypal_*_sweeper.py` 依赖 `app` + `cdp`（`cdp.py` 在 `run-logs/`，是 BitBrowser CDP 工具）
- `stripe_fingerprint.py` 当前从 `run-logs/{confirm_body.txt, paypal_confirm_post.txt}` 读 capture

**关键发现**：
- `app.py` 完全干净，可以不动
- `orchestrator_v3.py` 是用户主命令，应该提到根；但内部 7 个硬编码路径要同步修改
- 其它脚本都是历史debug/弃用 PoC（PayPal 死锁路径已最终验证不可破），可以归档但不要删

---

## 二、目标结构

```
原始源码/
├── app.py                       生产 (FastAPI 主)
├── stripe_fingerprint.py        生产 (反爬复用)
├── orchestrator_v3.py           生产 (GoPay 长链一行命令) ← 从 run-logs/ 迁出
├── access_token.txt             凭证（动态，注意 .gitignore） ← 从 run-logs/ 迁出
├── data/                        ← 新建：fingerprint 数据源（代码必需读）
│   ├── confirm_body.txt         GoPay 抓包（fingerprint 复用数据源）
│   └── paypal_confirm_post.txt  PayPal 抓包（fingerprint 复用数据源）
├── public/, success_links/, Dockerfile, docker-compose.yml, requirements.txt, README.md, .gitignore, .dockerignore
└── run-logs/                     ← 只留：日志/debug/历史产物/旧实验/docs
    ├── 项目整理README.md           ← 本文件
    ├── FINAL_REPORT.md           技术总结报告
    ├── GOPAY_TASK.md             完整探测过程
    ├── orchestrator_v3_run.log   ← orchestrator_v3 最近一次run-logs（保留位置，输出位置不变）
    ├── gopay_midtrans_url.txt    ← 最近一次输出的 midtrans URL（保留位置）
    ├── gopay_redirect_FOUND.txt  历史输出（早期）
    ├── first_confirm_response.json / cs_after_approve.json / intent_get_response.json
    │                              ← orchestrator_v3 三个 dump（保留位置）
    ├── id_window.json / jp_window.json / mailtm.json
    │                              状态/凭证（BitBrowser/邮箱旧用，已弃用但保留）
    ├── debug/                     ← 新建子目录：历史脚本 + 弃用 PoC + 旧抓包
    │   ├── BitBrowser 工具:      cdp.py, bit_id_window.py, bit_jp_fresh.py
    │   ├── 邮箱辅助:             mailtm_helper.py
    │   ├── 旧 PoC (死锁路径):     orchestrator_paypal.py, orchestrator_zero_gopay.py
    │   ├── 攻击实验:             _attack_a.py, _attack_a2.py, _attack_a3.py, _attack_cs.txt, _attack_secret.txt
    │   ├── 浏览器辅助实验:        _helper_click.py, _helper_continue.py, _helper_submit_now.py
    │   ├── D-2 抓包debug:         _d2_capture.py, _d2_capture2.py, _d2_debug.py
    │   ├── PayPal sweep 脚本:    paypal_fresh_combo_sweeper.py, paypal_region_sweeper.py
    │   ├── PayPal sweep 产物:    paypal_fresh_combo_sweep.json, paypal_fresh_combo_sweeper_run.log,
    │   │                         paypal_region_sweep.json, paypal_region_sweeper_run.log,
    │   │                         paypal_fresh_us_retry.log, paypal_fresh_us_retry2.log
    │   ├── 历史抓包样本:          paypal_fresh_confirm_post_2.txt, paypal_sweep_confirm_post.txt,
    │   │                         zero_confirm_post.txt
    │   ├── 历史响应快照:          paypal_confirm_response.json, paypal_fresh_confirm_response_2.json,
    │   │                         paypal_sweep_confirm_response.json, paypal_orchestrator_run.log,
    │   │                         paypal_intent_get.json, paypal_protocol_followup.json,
    │   │                         paypal_protocol_probe.json, paypal_second_confirm.json,
    │   │                         zero_2nd_confirm.json, zero_confirm_resp.json
    │   ├── 截图:                  paypal_after_fill.png, paypal_zero_checkout.png
    │   └── 杂项:                  _stripe_init_new.json, d2_traffic.json
    └── stripe_reverse/           反向材料 + 实验脚本（位置保持）
        ├── raw/                   stripe.js v3 五份 raw 源（反向材料，必须保留）
        │   ├── controller.{html,js}, m_inner.html, m_out.js, m-outer.{html,js},
        │   ├── shared.js, v3_main.js
        ├── _replay_test.py + _replay_confirm_response.json + _replay_confirm_post.txt
        │                          PayPal fingerprint 复用首次实测（已成功）
        ├── _gopay_pure_python.py + _gopay_*.{json,log,txt}
        │                          GoPay 纯 Python 端到端 PoC（已成功）
        ├── _gopay_zero_new_path.py + _gopay_zero_*.{json,log,txt}
        │                          GoPay 0 元尝试（已失败，stripe SI 死锁）
        ├── _paypal_zero_dollar_v2.py + _paypal_v2_*.{json,log,txt}
        │                          PayPal 0 元新机制再战（4 region 全死锁的证据）
        ├── _paypal_zero_new_path.py + _paypal_zero_*.{json,log,txt}
        │                          PayPal 0 元早期尝试
        ├── _pi_direct_create.py + _pi_direct_results.json
        │                          PI 直创实验
        └── _si_to_pi_injection.py + _si_to_pi_g8_retry.py + _si_to_pi_{results.json,run.log}
                                   SI→PI 注入实验
```

---

## 三、详细执行步骤

> 工作目录：`F:\C++\本地长链生成邮箱修复\原始源码`
>
> 所有命令在 Git Bash 下跑。PowerShell 用户把 `mv` 换成 `Move-Item`，`mkdir -p` 换成 `New-Item -ItemType Directory -Force`。

### Step 1：创建目标目录

```bash
mkdir -p data run-logs/debug
```

### Step 2：移动 4 个生产文件出 `run-logs/`

```bash
mv run-logs/orchestrator_v3.py .
mv run-logs/access_token.txt .
mv run-logs/confirm_body.txt data/
mv run-logs/paypal_confirm_post.txt data/
```

### Step 3：归档 `run-logs/debug/` — 移动 30+ 个debug文件

按类别批量移动（一次一组，便于回滚）：

```bash
# 3.1 BitBrowser 工具
mv run-logs/cdp.py run-logs/bit_id_window.py run-logs/bit_jp_fresh.py run-logs/debug/

# 3.2 邮箱辅助
mv run-logs/mailtm_helper.py run-logs/debug/

# 3.3 旧 PoC（死锁路径）
mv run-logs/orchestrator_paypal.py run-logs/orchestrator_zero_gopay.py run-logs/debug/

# 3.4 攻击实验
mv run-logs/_attack_a.py run-logs/_attack_a2.py run-logs/_attack_a3.py run-logs/debug/
mv run-logs/_attack_cs.txt run-logs/_attack_secret.txt run-logs/debug/

# 3.5 浏览器辅助实验
mv run-logs/_helper_click.py run-logs/_helper_continue.py run-logs/_helper_submit_now.py run-logs/debug/

# 3.6 D-2 抓包debug
mv run-logs/_d2_capture.py run-logs/_d2_capture2.py run-logs/_d2_debug.py run-logs/debug/

# 3.7 PayPal sweep 脚本 + 产物
mv run-logs/paypal_fresh_combo_sweeper.py run-logs/paypal_region_sweeper.py run-logs/debug/
mv run-logs/paypal_fresh_combo_sweep.json run-logs/paypal_fresh_combo_sweeper_run.log run-logs/debug/
mv run-logs/paypal_region_sweep.json run-logs/paypal_region_sweeper_run.log run-logs/debug/
mv run-logs/paypal_fresh_us_retry.log run-logs/paypal_fresh_us_retry2.log run-logs/debug/

# 3.8 历史抓包样本（不参与生产 fingerprint 复用的次要样本）
mv run-logs/paypal_fresh_confirm_post_2.txt run-logs/paypal_sweep_confirm_post.txt run-logs/zero_confirm_post.txt run-logs/debug/

# 3.9 历史响应快照 + 旧 log
mv run-logs/paypal_confirm_response.json run-logs/paypal_fresh_confirm_response_2.json run-logs/paypal_sweep_confirm_response.json run-logs/debug/
mv run-logs/paypal_orchestrator_run.log run-logs/paypal_intent_get.json run-logs/debug/
mv run-logs/paypal_protocol_followup.json run-logs/paypal_protocol_probe.json run-logs/paypal_second_confirm.json run-logs/debug/
mv run-logs/zero_2nd_confirm.json run-logs/zero_confirm_resp.json run-logs/debug/

# 3.10 截图
mv run-logs/paypal_after_fill.png run-logs/paypal_zero_checkout.png run-logs/debug/

# 3.11 杂项实验产物
mv run-logs/_stripe_init_new.json run-logs/d2_traffic.json run-logs/debug/
```

### Step 4：保留在 `run-logs/` 根的文件（不动）

- `FINAL_REPORT.md`, `GOPAY_TASK.md`, `项目整理README.md`（本文件）— docs
- `orchestrator_v3_run.log` — orchestrator_v3 输出位置（代码硬编码，保持）
- `gopay_midtrans_url.txt`, `gopay_redirect_FOUND.txt` — 输出长链
- `first_confirm_response.json`, `cs_after_approve.json`, `intent_get_response.json` — orchestrator_v3 三个 dump
- `id_window.json`, `jp_window.json`, `mailtm.json` — 状态/凭证（BitBrowser 旧窗口、mail.tm 临时邮箱）

### Step 5：清理编译缓存

```bash
rm -rf __pycache__ run-logs/__pycache__
```

`__pycache__` 内含旧模块路径，移动后必须清理。

### Step 6：代码修改

#### 6.1 `stripe_fingerprint.py` — 改 capture 数据源路径

定位常量 `_LOG_DIR`（当前在文件第 32 行附近），修改为读 `data/` 优先、`run-logs/` 兼容：

```python
# 原
_ROOT = Path(__file__).resolve().parent
_LOG_DIR = _ROOT / "run-logs"

# 改为
_ROOT = Path(__file__).resolve().parent
_DATA_DIR = _ROOT / "data"
_LEGACY_LOG_DIR = _ROOT / "run-logs"   # fallback：兼容未整理项目
```

然后在 `_resolve_capture_path()` 里改成两级查找：

```python
def _resolve_capture_path(link_type: str) -> Path:
    candidates = _CAPTURE_FILES.get(link_type, _CAPTURE_FILES["paypal"])
    for name in candidates:
        for parent in (_DATA_DIR, _LEGACY_LOG_DIR):
            p = parent / name
            if p.is_file() and p.stat().st_size > 0:
                return p
    raise FingerprintNotFound(
        f"no capture file found for link_type={link_type!r}; "
        f"tried {candidates} under {_DATA_DIR} and {_LEGACY_LOG_DIR}"
    )
```

CLI 测试：`python stripe_fingerprint.py dump gopay` 应输出 4 个字段不报错。

#### 6.2 `orchestrator_v3.py` — 改 ROOT + 8 个硬编码路径

文件提到根后，原 `ROOT = ...parent.parent` 要改成 `.parent`：

```python
# 原（line 34）
ROOT = Path(__file__).resolve().parent.parent

# 改为
ROOT = Path(__file__).resolve().parent
```

然后改 `CONFIRM_BODY_PATH` 等常量（lines 44-50）：

```python
# 原
CONFIRM_BODY_PATH = ROOT / "run-logs" / "confirm_body.txt"
TOKEN_PATH = ROOT / "run-logs" / "access_token.txt"
OUTPUT_URL_PATH = ROOT / "run-logs" / "gopay_midtrans_url.txt"
RUN_LOG_PATH = ROOT / "run-logs" / "orchestrator_v3_run.log"
INTENT_DUMP_PATH = ROOT / "run-logs" / "intent_get_response.json"
CS_DUMP_PATH = ROOT / "run-logs" / "cs_after_approve.json"
FIRST_CONFIRM_DUMP_PATH = ROOT / "run-logs" / "first_confirm_response.json"

# 改为
CONFIRM_BODY_PATH = ROOT / "data" / "confirm_body.txt"
TOKEN_PATH = ROOT / "access_token.txt"
OUTPUT_URL_PATH = ROOT / "run-logs" / "gopay_midtrans_url.txt"           # 不变（输出）
RUN_LOG_PATH = ROOT / "run-logs" / "orchestrator_v3_run.log"             # 不变（输出）
INTENT_DUMP_PATH = ROOT / "run-logs" / "intent_get_response.json"         # 不变（输出）
CS_DUMP_PATH = ROOT / "run-logs" / "cs_after_approve.json"                # 不变（输出）
FIRST_CONFIRM_DUMP_PATH = ROOT / "run-logs" / "first_confirm_response.json" # 不变（输出）
```

**推荐合并**：替换文件中第 78-86 行 inline parse capture 的代码，改成调用 `stripe_fingerprint`：

```python
# 原
if not CONFIRM_BODY_PATH.exists():
    log(f"ABORT: missing fingerprint capture {CONFIRM_BODY_PATH}")
    return 1
cap_body_text = CONFIRM_BODY_PATH.read_text(encoding="utf-8").strip()
capture = dict(up.parse_qsl(cap_body_text, keep_blank_values=True))

# 改为
import stripe_fingerprint
try:
    capture = stripe_fingerprint.load_capture("gopay")
    cap_body_text = CONFIRM_BODY_PATH.read_text(encoding="utf-8").strip()  # build_replay_body 仍需原 body 做替换
except stripe_fingerprint.FingerprintNotFound as e:
    log(f"ABORT: {e}")
    return 1
```

> **注意**：`build_replay_body` 函数（line 204-227）依赖完整原 body 做字符串替换（替换 cs_id / pm_id / init_checksum 等），所以 `cap_body_text` 仍要读原文件。只是把"路径检查 + parse"这两步交给 `stripe_fingerprint.load_capture`。

#### 6.3 `app.py` — 抽取 `make_id_session` + `BETA_GET_PARAMS_FOR_MATERIALIZE`（可选）

`orchestrator_v3.py` 内的 `make_id_session()`（line 65-72）和 `BETA_GET_PARAMS`（line 323-336）这两个**通用工具**可以提到 `app.py` 作为顶级辅助函数 / 常量，将来其它脚本可复用：

在 `app.py` 末尾（或 `build_stripe_session` 函数附近）追加：

```python
def build_stripe_id_session(req: LongLinkRequest):
    """印尼出口 stripe session（GoPay 相关 stripe 调用必须 ID 出口的兜底场景用）。"""
    proxy = os.getenv("OPENAI_PAY_GOPAY_PROVIDER_PROXY", "").strip()
    if not proxy:
        raise RuntimeError("请设置 OPENAI_PAY_GOPAY_PROVIDER_PROXY。")
    return build_stripe_session(req, proxy_override=proxy), proxy


# 用于 GET /v1/payment_pages/{cs} 时让 stripe 返回物化的 payment_intent
BETA_GET_PARAMS_FOR_MATERIALIZE = {
    "elements_session_client[client_betas][0]": "custom_checkout_server_updates_1",
    "elements_session_client[client_betas][1]": "custom_checkout_manual_approval_1",
    "elements_session_client[elements_init_source]": "custom_checkout",
    "elements_session_client[referrer_host]": "chatgpt.com",
    "elements_session_client[is_aggregation_expected]": "false",
    "elements_options_client[saved_payment_method][enable_save]": "never",
    "elements_options_client[saved_payment_method][enable_redisplay]": "never",
    "_stripe_version": "2025-03-31.basil; checkout_server_update_beta=v1; checkout_manual_approval_preview=v1",
}
```

> 注意：调用方仍需补 `key`、`elements_session_client[session_id]`、`stripe_js_id`、`locale` 等非通用字段。

然后 `orchestrator_v3.py` 内：
- `make_id_session(req)` → `app.build_stripe_id_session(req)`
- `BETA_GET_PARAMS` → 基于 `app.BETA_GET_PARAMS_FOR_MATERIALIZE` 加固定字段

**这一步是可选优化**，不做也不影响功能；做了让代码更整洁、且其它脚本（旧 `orchestrator_paypal.py` / 新的 `_paypal_zero_dollar_v2.py`）将来想复用更方便。

#### 6.4 `.gitignore` 加入根凭证和 `data/` 抓包样本（如果还没加）

```bash
grep -q "^access_token.txt$" .gitignore || echo "access_token.txt" >> .gitignore
grep -q "^data/confirm_body\\*.txt$" .gitignore || echo "data/confirm_body*.txt" >> .gitignore
grep -q "^data/paypal_confirm_post\\*.txt$" .gitignore || echo "data/paypal_confirm_post*.txt" >> .gitignore
```

凭证和 fingerprint 抓包样本不入库。

---

## 四、回归验证（必跑）

整理完成后必须跑一次确认没破坏功能：

```bash
# 1. 模块 sanity check
python stripe_fingerprint.py dump gopay
# 期望：输出 4 个字段 JSON

python stripe_fingerprint.py dump paypal
# 期望：输出 4 个字段 JSON

python -c "import app; print('app OK')"
# 期望：app OK（无异常）

# 2. 端到端跑一次 orchestrator_v3
python orchestrator_v3.py
# 期望：约 30-60s 出 https://app.midtrans.com/snap/v4/redirection/{uuid}
# 写入 run-logs/gopay_midtrans_url.txt

# 3. FastAPI 启动 sanity
python -c "import app; print('endpoints:', len(app.app.routes))"
```

任一步失败 → 回滚（见第六节）。

---

## 五、文件去向完整对照表（共 58+ 顶层文件）

| 文件 | 当前位置 | 新位置 | 类型 |
|---|---|---|---|
| orchestrator_v3.py | run-logs/ | **/** | 生产 |
| access_token.txt | run-logs/ | **/** | 凭证 |
| confirm_body.txt | run-logs/ | **data/** | 生产数据 |
| paypal_confirm_post.txt | run-logs/ | **data/** | 生产数据 |
| cdp.py | run-logs/ | run-logs/**debug/** | 工具（弃用） |
| bit_id_window.py | run-logs/ | run-logs/**debug/** | 工具（弃用） |
| bit_jp_fresh.py | run-logs/ | run-logs/**debug/** | 工具（弃用） |
| mailtm_helper.py | run-logs/ | run-logs/**debug/** | 工具（弃用） |
| orchestrator_paypal.py | run-logs/ | run-logs/**debug/** | 旧 PoC |
| orchestrator_zero_gopay.py | run-logs/ | run-logs/**debug/** | 旧 PoC |
| _attack_a.py, _attack_a2.py, _attack_a3.py, _attack_cs.txt, _attack_secret.txt | run-logs/ | run-logs/**debug/** | 攻击实验 |
| _helper_click.py, _helper_continue.py, _helper_submit_now.py | run-logs/ | run-logs/**debug/** | 浏览器辅助 |
| _d2_capture.py, _d2_capture2.py, _d2_debug.py | run-logs/ | run-logs/**debug/** | D-2 debug |
| paypal_fresh_combo_sweeper.py, paypal_region_sweeper.py | run-logs/ | run-logs/**debug/** | PayPal sweep |
| paypal_fresh_combo_sweep.json + _run.log | run-logs/ | run-logs/**debug/** | sweep 产物 |
| paypal_region_sweep.json + _run.log | run-logs/ | run-logs/**debug/** | sweep 产物 |
| paypal_fresh_us_retry.log, paypal_fresh_us_retry2.log | run-logs/ | run-logs/**debug/** | sweep 产物 |
| paypal_fresh_confirm_post_2.txt | run-logs/ | run-logs/**debug/** | 次要抓包 |
| paypal_sweep_confirm_post.txt | run-logs/ | run-logs/**debug/** | 次要抓包 |
| zero_confirm_post.txt | run-logs/ | run-logs/**debug/** | 次要抓包 |
| paypal_confirm_response.json, paypal_fresh_confirm_response_2.json, paypal_sweep_confirm_response.json | run-logs/ | run-logs/**debug/** | 历史快照 |
| paypal_orchestrator_run.log, paypal_intent_get.json | run-logs/ | run-logs/**debug/** | 历史快照 |
| paypal_protocol_followup.json, paypal_protocol_probe.json, paypal_second_confirm.json | run-logs/ | run-logs/**debug/** | 历史快照 |
| zero_2nd_confirm.json, zero_confirm_resp.json | run-logs/ | run-logs/**debug/** | 历史快照 |
| paypal_after_fill.png, paypal_zero_checkout.png | run-logs/ | run-logs/**debug/** | 截图 |
| _stripe_init_new.json, d2_traffic.json | run-logs/ | run-logs/**debug/** | 杂项产物 |
| **以下保留位置不变（输出/状态/docs）：** | | | |
| FINAL_REPORT.md, GOPAY_TASK.md, 项目整理README.md | run-logs/ | run-logs/ | docs |
| orchestrator_v3_run.log | run-logs/ | run-logs/ | orchestrator 输出 |
| gopay_midtrans_url.txt, gopay_redirect_FOUND.txt | run-logs/ | run-logs/ | 长链输出 |
| first_confirm_response.json, cs_after_approve.json, intent_get_response.json | run-logs/ | run-logs/ | orchestrator dump |
| id_window.json, jp_window.json, mailtm.json | run-logs/ | run-logs/ | 状态/凭证 |
| stripe_reverse/ 整个子目录 | run-logs/ | run-logs/ | 反向材料 + 实验 |

---

## 六、回滚步骤（如果整理后跑不通）

```bash
# 把生产文件移回 run-logs/
mv orchestrator_v3.py run-logs/
mv access_token.txt run-logs/
mv data/confirm_body.txt run-logs/
mv data/paypal_confirm_post.txt run-logs/
rmdir data

# 把 run-logs/debug/ 下所有文件 mv 回 run-logs/
mv run-logs/debug/* run-logs/
rmdir run-logs/debug

# 如果有 git，可回滚代码改动
git checkout -- orchestrator_v3.py stripe_fingerprint.py app.py Dockerfile .gitignore
# 当前实测没有 .git；从执行前 Temp 备份恢复：
# C:\Users\ADMINI~1\AppData\Local\Temp\openai_pay_backup_20260618_113030
```

整理前建议先 `git stash` 或拷贝整个 `原始源码/` 文件夹做备份。

---

## 七、风险与注意事项

1. **生产路径硬编码**：`orchestrator_v3.py` 内 7 个路径常量必须同步改，漏改一个就跑不动（特别注意 `CONFIRM_BODY_PATH` 和 `TOKEN_PATH`）
2. **`build_replay_body` 仍需读完整 capture body**：不能只用 `stripe_fingerprint.load_capture` 返回的 dict，因为它要原始 URL-encoded 字符串做字符串替换（`re.search(r"cs_live_[A-Za-z0-9]+", cap_body_text).group(0)` 来定位原 cs_id 然后整 body 替换）
3. **`__pycache__` 必清**：旧的 .pyc 文件指向旧路径，跑会 import 报错
4. **`access_token.txt` 移到根 ≠ 公开**：必须确认 `.gitignore` 已忽略，否则有泄漏风险
5. **`run-logs/debug/` 内的脚本依赖位置敏感**：`cdp.py` 移走后，同目录的 `orchestrator_paypal.py` 仍能 `import cdp as cdp_mod`（同在 `debug/` 下），但如果想跑这些旧脚本，工作目录要切到 `run-logs/debug/`，否则 `sys.path` 里没它们
6. **`stripe_reverse/` 内的实验脚本不修改**：它们都是历史快照，`import app` 用的相对路径仍能从 `parent.parent.parent` 找到，不动它们最安全
7. **回归验证不要跳过**：移动+改路径后必须跑一次 orchestrator_v3.py 实测，光 import 检查不够
8. **fingerprint capture 过期**：如果跑回归时 stripe 返回 4xx 且 error message 提到 `js_checksum`/`rv_timestamp`/`version` 任一字段，说明 stripe 后端轮换了规则，**这跟整理无关**，需要重新抓 capture（用旧 BitBrowser 流程：debug/cdp.py + 真浏览器）

---

## 八、为什么这样设计

| 决策 | 理由 |
|---|---|
| 生产代码移到根 | 用户 `python orchestrator_v3.py` 一行命令；不用 cd 到 `run-logs/` |
| 新建 `data/` 而不是 `assets/` 或 `resources/` | `data/` 更短、更通用；fingerprint capture 是"运行需要读的数据"不是"静态资源" |
| 抓包样本不放根目录 | 文件名 `confirm_body.txt` 太通用，放根目录视觉混乱；且只有 2 个文件单独建 `data/` 浪费 → 但 stripe_fingerprint 可能将来支持 `link_brand`/`apple_pay` 等更多 capture，扩展性强 |
| `access_token.txt` 放根 | 跟 `app.py` 同级，符合"主程序+主凭证"惯例；如未来加更多 secret 再考虑建 `secrets/` |
| 旧 PoC 不删只归档 | 万一 fingerprint 复用方案被 stripe 反制，旧 BitBrowser 流程可以即时复活当 fallback；保留是低成本高保险 |
| `run-logs/debug/` 用中文 | 跟 `run-logs/` 风格一致；CLAUDE.md 全局规则要求"文件夹用中文命名" |
| `run-logs/debug/` 不进一步分子目录 | 文件数不到 35 个，过度分类反而难找；后续如真要细分再说 |
| `stripe_reverse/` 完全不动 | 它内部已有自洽组织（raw/ + 实验脚本 + 实验产物），且各种 `_*.py` 都用 `ROOT = ...parent.parent.parent` 三级回溯，乱动会断 import |
| 不删 `__pycache__/`（指 Step 5 之外的） | Python 自动重建 |
| 不把 orchestrator_v3 合进 app.py | app.py 已 2302 行；orchestrator 是"端到端 PoC + CLI 入口"，独立成文件更清晰 |

---

## 九、整理后用户视角

整理前：
```bash
python "run-logs/orchestrator_v3.py"
type "run-logs/gopay_midtrans_url.txt"
```

整理后：
```bash
python orchestrator_v3.py
type run-logs/gopay_midtrans_url.txt
```

**根目录视觉**整理前 9 个条目 → 整理后 14 个条目（多了 `orchestrator_v3.py` + `access_token.txt` + `data/`，并保留原有 `public/`、`success_links/`、`run-logs/`），都是真正生产/运行相关入口，没有debug噪音。

**run-logs/ 视觉**整理前顶层 58 个文件 → 整理后 12 个文件 + `debug/` 子目录 + `stripe_reverse/` 子目录，留下的都是日志/输出/状态/docs/反向材料，目录用途清晰。

---

## 十、操作清单（一次性 Bash 脚本）

如果想一次性执行（**建议先 git commit 当前状态做备份**）：

```bash
#!/bin/bash
set -e
cd "F:/C++/本地长链生成邮箱修复/原始源码"

# Step 1-2: 建目录 + 移动生产文件
mkdir -p data run-logs/debug
mv run-logs/orchestrator_v3.py .
mv run-logs/access_token.txt .
mv run-logs/confirm_body.txt data/
mv run-logs/paypal_confirm_post.txt data/

# Step 3: 归档debug（顺序不敏感，分组执行便于看进度）
mv run-logs/cdp.py run-logs/bit_id_window.py run-logs/bit_jp_fresh.py run-logs/mailtm_helper.py run-logs/debug/
mv run-logs/orchestrator_paypal.py run-logs/orchestrator_zero_gopay.py run-logs/debug/
mv run-logs/_attack_a.py run-logs/_attack_a2.py run-logs/_attack_a3.py run-logs/_attack_cs.txt run-logs/_attack_secret.txt run-logs/debug/
mv run-logs/_helper_click.py run-logs/_helper_continue.py run-logs/_helper_submit_now.py run-logs/debug/
mv run-logs/_d2_capture.py run-logs/_d2_capture2.py run-logs/_d2_debug.py run-logs/debug/
mv run-logs/paypal_fresh_combo_sweeper.py run-logs/paypal_region_sweeper.py run-logs/debug/
mv run-logs/paypal_fresh_combo_sweep.json run-logs/paypal_fresh_combo_sweeper_run.log run-logs/debug/
mv run-logs/paypal_region_sweep.json run-logs/paypal_region_sweeper_run.log run-logs/debug/
mv run-logs/paypal_fresh_us_retry.log run-logs/paypal_fresh_us_retry2.log run-logs/debug/
mv run-logs/paypal_fresh_confirm_post_2.txt run-logs/paypal_sweep_confirm_post.txt run-logs/zero_confirm_post.txt run-logs/debug/
mv run-logs/paypal_confirm_response.json run-logs/paypal_fresh_confirm_response_2.json run-logs/paypal_sweep_confirm_response.json run-logs/debug/
mv run-logs/paypal_orchestrator_run.log run-logs/paypal_intent_get.json run-logs/debug/
mv run-logs/paypal_protocol_followup.json run-logs/paypal_protocol_probe.json run-logs/paypal_second_confirm.json run-logs/debug/
mv run-logs/zero_2nd_confirm.json run-logs/zero_confirm_resp.json run-logs/debug/
mv run-logs/paypal_after_fill.png run-logs/paypal_zero_checkout.png run-logs/debug/
mv run-logs/_stripe_init_new.json run-logs/d2_traffic.json run-logs/debug/

# Step 5: 清编译缓存
rm -rf __pycache__ run-logs/__pycache__

# Step 6: 代码修改（手动改，照本文 §6.1, §6.2, §6.3, §6.4）
# 不在脚本里做，避免误改

# Step 7: gitignore
grep -q "^access_token.txt$" .gitignore || echo "access_token.txt" >> .gitignore
grep -q "^data/confirm_body\\*.txt$" .gitignore || echo "data/confirm_body*.txt" >> .gitignore
grep -q "^data/paypal_confirm_post\\*.txt$" .gitignore || echo "data/paypal_confirm_post*.txt" >> .gitignore

echo "整理完成。下一步：手动按本文 §6 改代码，然后跑 §4 回归。"
```

---

## 附录：当前状态实测命令（验证整理前后是否一致）

```bash
# 整理前
ls run-logs/ | wc -l         # 整理前实测约 60（58 文件 + 2 目录）
ls run-logs/debug/ 2>/dev/null # 应不存在
ls data/ 2>/dev/null          # 应不存在
ls orchestrator_v3.py 2>/dev/null  # 应不存在（在 run-logs/ 下）

# 整理后
ls run-logs/ | wc -l         # 应 ≈ 14 (12 文件 + debug/ + stripe_reverse/)
ls run-logs/debug/ | wc -l     # 应 ≈ 42
ls data/                      # confirm_body.txt + paypal_confirm_post.txt
ls orchestrator_v3.py         # 存在
python orchestrator_v3.py     # 端到端拿到 midtrans URL
```
