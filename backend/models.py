import httpx
from langsmith import traceable

@traceable(name="llm_call")
async def call_llm(provider: str, model: str, api_key: str, system_prompt: str, user_prompt: str) -> str:
    if provider == "ollama":
        return await _call_ollama(model, system_prompt, user_prompt)
    if provider == "claude":
        return await _call_claude(model, api_key, system_prompt, user_prompt)
    if provider == "openai":
        return await _call_openai(model, api_key, system_prompt, user_prompt)
    raise ValueError(f"Unknown provider: {provider}")


async def _call_ollama(model: str, system_prompt: str, user_prompt: str) -> str:
    async with httpx.AsyncClient(timeout=120) as client:
        res = await client.post(
            "http://localhost:11434/api/chat",
            json={
                "model": model,
                "stream": False,
                "format": "json",
                "options": {"temperature": 0.2},
                "messages": [
                    {"role": "system", "content": system_prompt},
                    {"role": "user",   "content": user_prompt},
                ],
            },
        )
        res.raise_for_status()
        return res.json()["message"]["content"]


async def _call_claude(model: str, api_key: str, system_prompt: str, user_prompt: str) -> str:
    async with httpx.AsyncClient(timeout=120) as client:
        res = await client.post(
            "https://api.anthropic.com/v1/messages",
            headers={
                "x-api-key": api_key,
                "anthropic-version": "2023-06-01",
                "Content-Type": "application/json",
            },
            json={
                "model": model,
                "max_tokens": 4096,
                "temperature": 0.2,
                "system": system_prompt,
                "messages": [{"role": "user", "content": user_prompt}],
            },
        )
        res.raise_for_status()
        return res.json()["content"][0]["text"]


async def _call_openai(model: str, api_key: str, system_prompt: str, user_prompt: str) -> str:
    async with httpx.AsyncClient(timeout=120) as client:
        res = await client.post(
            "https://api.openai.com/v1/chat/completions",
            headers={
                "Authorization": f"Bearer {api_key}",
                "Content-Type": "application/json",
            },
            json={
                "model": model,
                "temperature": 0.2,
                "response_format": {"type": "json_object"},
                "messages": [
                    {"role": "system", "content": system_prompt},
                    {"role": "user",   "content": user_prompt},
                ],
            },
        )
        res.raise_for_status()
        return res.json()["choices"][0]["message"]["content"]
