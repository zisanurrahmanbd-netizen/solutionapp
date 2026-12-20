import json
import os
from flask import Flask, request, jsonify
from openai import OpenAI
from openai import APIStatusError as OpenAIAPIStatusError
from anthropic import Anthropic
from anthropic import APIStatusError as AnthropicAPIStatusError

app = Flask(__name__)

# ── RouterPlus configuration (set ROUTERPLUS_API_KEY on the server only) ────
ROUTERPLUS_OPENAI_BASE_URL = "https://api.routerplus.com/v1"
ROUTERPLUS_ANTHROPIC_BASE_URL = "https://api.routerplus.com"
BILLING_URL = "https://app.routerplus.com/console/billing"
MIN_TOP_UP_USD = 25

# Model ids come from https://app.routerplus.com/api/models.json.
# GPT and Gemini use /v1/chat/completions; Claude uses /v1/messages.
MODELS = {
    "gpt-4o-mini": {
        "label": "GPT-4o mini",
        "provider": "openai",
        "max_output_tokens": 16384,
    },
    "google/gemini-2.5-flash": {
        "label": "Gemini 2.5 Flash",
        "provider": "openai",
        "max_output_tokens": 65536,
    },
    "claude-haiku-4-5": {
        "label": "Claude Haiku 4.5",
        "provider": "anthropic",
        "max_output_tokens": 64000,
    },
}
DEFAULT_MODEL = "gpt-4o-mini"
BRIEF_MAX_TOKENS = 600

BRIEF_SYSTEM_PROMPT = (
    "You are the AI recovery analyst for a bank recovery operations dashboard. "
    "Use only the supplied portfolio snapshot. Do not invent numbers or customer details. "
    "Write a concise, practical brief under 180 words with: "
    "1) the most important risk, 2) two concrete next actions, and 3) one metric to watch. "
    "Use plain text with short lines. Do not include personal data."
)

CORS_ORIGINS = (
    "https://solution.freebuff.app",
    "https://zisanurrahmanbd-netizen.github.io",
    "http://localhost:3000",
    "http://localhost:5173",
)


def _cors(resp):
    origin = request.headers.get("Origin", "")
    if origin in CORS_ORIGINS or origin.endswith(".freebuff.app"):
        resp.headers["Access-Control-Allow-Origin"] = origin
    else:
        resp.headers["Access-Control-Allow-Origin"] = "*"
    resp.headers["Access-Control-Allow-Methods"] = "POST, GET, OPTIONS"
    resp.headers["Access-Control-Allow-Headers"] = "Content-Type"
    resp.headers["Access-Control-Max-Age"] = "86400"
    return resp


def _api_key():
    return (os.environ.get("ROUTERPLUS_API_KEY") or "").strip()


def _model_list():
    return [
        {"id": model_id, "label": cfg["label"], "provider": cfg["provider"]}
        for model_id, cfg in MODELS.items()
    ]


def _response_request_id(resp):
    return getattr(resp, "_request_id", None) or getattr(resp, "id", None)


def _usage_cost(resp):
    usage = getattr(resp, "usage", None)
    if usage is None:
        return None
    if isinstance(usage, dict):
        return usage.get("cost")
    cost = getattr(usage, "cost", None)
    if cost is not None:
        return cost
    extra = getattr(usage, "model_extra", None)
    if isinstance(extra, dict):
        return extra.get("cost")
    dump = getattr(usage, "model_dump", None)
    if callable(dump):
        try:
            dumped = dump()
            if isinstance(dumped, dict):
                return dumped.get("cost")
        except Exception:
            pass
    return None


def _extract_gateway_error(exc):
    response = getattr(exc, "response", None)
    status = getattr(exc, "status_code", None)
    if status is None and response is not None:
        status = getattr(response, "status_code", None)

    body = {}
    if response is not None:
        try:
            parsed = response.json()
            if isinstance(parsed, dict):
                body = parsed
        except Exception:
            pass

    error = body.get("error") if isinstance(body.get("error"), dict) else {}
    metadata = error.get("metadata") if isinstance(error.get("metadata"), dict) else {}
    headers = getattr(response, "headers", {}) or {}
    try:
        header_get = headers.get
    except Exception:
        header_get = lambda _name: None

    error_type = (
        metadata.get("error_type")
        or error.get("error_type")
        or header_get("x-tm-error-code")
    )
    message = error.get("message") or body.get("message")
    request_id = header_get("x-request-id")
    return status or 502, error_type, message, request_id


def _call_model(model_id, user_prompt, api_key):
    cfg = MODELS[model_id]
    max_tokens = min(BRIEF_MAX_TOKENS, cfg["max_output_tokens"])

    if cfg["provider"] == "anthropic":
        client = Anthropic(
            base_url=ROUTERPLUS_ANTHROPIC_BASE_URL,
            api_key=api_key,
            max_retries=0,
            timeout=60.0,
        )
        resp = client.messages.create(
            model=model_id,
            max_tokens=max_tokens,
            system=BRIEF_SYSTEM_PROMPT,
            messages=[{"role": "user", "content": user_prompt}],
        )
        answer = "".join(
            block.text for block in resp.content if getattr(block, "type", None) == "text"
        ).strip()
        return answer, _response_request_id(resp), _usage_cost(resp)

    client = OpenAI(
        base_url=ROUTERPLUS_OPENAI_BASE_URL,
        api_key=api_key,
        max_retries=0,
        timeout=60.0,
    )
    resp = client.chat.completions.create(
        model=model_id,
        max_tokens=max_tokens,
        messages=[
            {"role": "system", "content": BRIEF_SYSTEM_PROMPT},
            {"role": "user", "content": user_prompt},
        ],
    )
    answer = (resp.choices[0].message.content or "").strip() if resp.choices else ""
    return answer, _response_request_id(resp), _usage_cost(resp)


@app.route("/api/ai", methods=["GET", "OPTIONS"])
def ai_info():
    if request.method == "OPTIONS":
        return _cors(app.response_class(status=204))
    return _cors(jsonify({
        "ok": True,
        "service": "ai",
        "configured": bool(_api_key()),
        "defaultModel": DEFAULT_MODEL,
        "models": _model_list(),
        "billingUrl": BILLING_URL,
        "creditNotice": (
            "Before test calls, add at least ${0} in RouterPlus credit at {1}.".format(
                MIN_TOP_UP_USD, BILLING_URL
            )
        ),
    }))


@app.route("/api/ai/brief", methods=["POST", "OPTIONS"])
def ai_brief():
    if request.method == "OPTIONS":
        return _cors(app.response_class(status=204))

    api_key = _api_key()
    if not api_key:
        return _cors(jsonify({
            "success": False,
            "error": "not_configured",
            "message": (
                "ROUTERPLUS_API_KEY is not set on the server. Add it to the server "
                "environment and restart the API before using the AI feature."
            ),
        })), 503

    data = request.get_json(silent=True) or {}
    model_id = str(data.get("model") or DEFAULT_MODEL).strip()
    if model_id not in MODELS:
        return _cors(jsonify({
            "success": False,
            "error": "invalid_model",
            "message": "Choose a model from the RouterPlus model list.",
            "models": [m["id"] for m in _model_list()],
        })), 400

    portfolio = data.get("portfolio")
    if not isinstance(portfolio, dict) or not portfolio:
        return _cors(jsonify({
            "success": False,
            "error": "invalid_request",
            "message": "A portfolio snapshot is required to generate a brief.",
        })), 400

    snapshot = json.dumps(portfolio, ensure_ascii=False, separators=(",", ":"))
    if len(snapshot) > 8000:
        snapshot = snapshot[:8000] + "…"
    user_prompt = (
        "Portfolio snapshot (JSON):\n{0}\n\n"
        "Write the recovery brief for the operations team now."
    ).format(snapshot)

    try:
        answer, request_id, cost = _call_model(model_id, user_prompt, api_key)
    except (OpenAIAPIStatusError, AnthropicAPIStatusError) as exc:
        status, error_type, upstream_message, request_id = _extract_gateway_error(exc)
        if status == 429 and error_type == "insufficient_quota":
            app.logger.warning(
                "RouterPlus insufficient_quota model=%s request_id=%s",
                model_id,
                request_id,
            )
            return _cors(jsonify({
                "success": False,
                "error": "insufficient_quota",
                "errorType": "insufficient_quota",
                "billingUrl": BILLING_URL,
                "requestId": request_id,
                "message": (
                    "RouterPlus needs credit before the AI feature can run. Add at least "
                    "${0} at {1}, then try again. Do not retry until credit is added."
                ).format(MIN_TOP_UP_USD, BILLING_URL),
            })), 429

        app.logger.warning(
            "RouterPlus error model=%s status=%s error_type=%s request_id=%s",
            model_id,
            status,
            error_type,
            request_id,
        )
        if error_type == "rate_limit":
            message = "RouterPlus rate limit reached. Wait a moment, then try again."
        elif error_type == "email_not_verified":
            message = "Verify your RouterPlus email before using the API key."
        elif error_type == "auth" or status in (401, 403):
            message = "RouterPlus rejected the API key. Check ROUTERPLUS_API_KEY on the server."
        elif error_type == "model_unavailable":
            message = "The selected model is not available on RouterPlus. Choose another model."
        else:
            message = upstream_message or "RouterPlus could not complete the request."
        response_status = status if 400 <= status < 500 else 502
        return _cors(jsonify({
            "success": False,
            "error": error_type or "routerplus_error",
            "errorType": error_type,
            "requestId": request_id,
            "message": message,
        })), response_status
    except Exception as exc:
        app.logger.exception("RouterPlus request failed model=%s", model_id)
        return _cors(jsonify({
            "success": False,
            "error": "routerplus_error",
            "message": "Could not reach RouterPlus. Check the server logs and try again.",
        })), 502

    if not answer:
        return _cors(jsonify({
            "success": False,
            "error": "empty_response",
            "message": "RouterPlus returned an empty answer. Try again.",
            "requestId": request_id,
        })), 502

    app.logger.info(
        "RouterPlus model=%s request_id=%s cost=%s",
        model_id,
        request_id,
        cost,
    )
    return _cors(jsonify({
        "success": True,
        "answer": answer,
        "model": model_id,
        "requestId": request_id,
        "cost": cost,
    }))


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=int(os.environ.get("PORT", "5001")))
