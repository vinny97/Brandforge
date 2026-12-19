"""Optional backend-only SDK client. No app definitions, deployments, or automatic retries.

stdin/stdout JSON protocol; used only when MODAL_TRANSPORT=sdk.
The caller persists call_id before polling. SDK credentials stay in the process environment.
"""
import asyncio
import base64
import json
import os
import sys
import modal

ALLOWED = {
    "brandforge-qwen-image": "QwenImage",
    "brandforge-ltx-video": "LtxVideo",
    "brandforge-wan-i2v": "WanImageToVideo",
    "brandforge-wan-a14b-i2v": "WanA14BImageToVideo",
}

async def main():
    if os.environ.get("MODAL_ENABLED") != "true":
        raise ValueError("Modal is disabled")
    request = json.load(sys.stdin)
    if request["operation"] == "spawn":
        app = request["app"]
        cls = ALLOWED[app]
        payload = request["payload"]
        if "image_base64" in payload:
            payload["image_bytes"] = base64.b64decode(payload.pop("image_base64"), validate=True)
        instance = modal.Cls.from_name(app, cls, environment_name=os.environ.get("MODAL_ENVIRONMENT", "main"))()
        call = await instance.generate.spawn.aio(**payload)
        print(json.dumps({"call_id": call.object_id}))
    elif request["operation"] == "get":
        call = modal.FunctionCall.from_id(request["call_id"])
        try:
            output = await call.get.aio(timeout=0)
        except TimeoutError:
            print(json.dumps({"pending": True}))
            return
        if isinstance(output, bytes):
            print(json.dumps({"base64": base64.b64encode(output).decode(), "mime_type": "video/mp4"}))
        else:
            # The Qwen SDK method returns a dict, unlike its raw PNG HTTP response.
            print(json.dumps({"base64": output["image_base64"], "mime_type": output["mime_type"], "width": output["width"], "height": output["height"], "model": output["model"]}))
    else:
        raise ValueError("Unsupported bridge operation")

if __name__ == "__main__":
    asyncio.run(main())
