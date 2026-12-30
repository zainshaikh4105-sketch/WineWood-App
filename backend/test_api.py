import asyncio
import base64
import io
import json

from PIL import Image
import tempfile
import unittest
from pathlib import Path
from unittest.mock import AsyncMock, patch

import httpx
from fastapi.testclient import TestClient

from . import formats, main


def png(width, height):
    buf = io.BytesIO()
    Image.new("RGB", (width, height), "red").save(buf, "PNG")
    return buf.getvalue()


def audio_fixture():
    out = io.BytesIO()
    formats.soundfile.write(out, formats.numpy.zeros(8000, dtype="float32"), 8000, format="FLAC")
    return out.getvalue()


class Pipeline(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        main.jobs.records.clear()
        main.progress.JOBS.clear()
        for cache in (main.cloud_cache, main.setup_cache, main.local_cache):
            cache.clear()
        self.calls = []
        self.image = True
        self.ps_unavailable = False
        self.client = TestClient(main.app, base_url="http://localhost")
        self.req = dict(kind="image", modelId="hidream-o1", prompt="city")
        real = httpx.AsyncClient
        self.enterContext(patch.object(main, "OUT", Path(self.temp.name)))
        self.enterContext(patch.object(main, "gpu_ready", True))
        self.enterContext(patch.object(httpx, "AsyncClient", lambda **kw: real(
            transport=httpx.MockTransport(self.handler), **kw)))

    def handler(self, request):
        path = request.url.path
        self.calls.append(path)
        if path == "/api/tags":
            return httpx.Response(200, json={"models": [{"name":"small:2b", "size": 2**31}]})
        if path == "/object_info/CheckpointLoaderSimple":
            choices = ["custom.safetensors", "ace_step_1_5_turbo_aio.safetensors"]
            return httpx.Response(200, json={"CheckpointLoaderSimple": {"input": {"required": {"ckpt_name": [choices]}}}})
        if path == "/system_stats":
            return httpx.Response(200, json={"devices":[{"type":"cuda","vram_total":6*2**30}]})
        if path == "/v1/images/generations":
            sent = json.loads(request.content)
            size, model = sent.get("size"), sent.get("model", "auto")
            self.asked = getattr(self, "asked", []) + [(model.split("/")[-1], size)]
            if model in main.SHAPED and model not in getattr(self, "shaped", []):
                return httpx.Response(400, json={"error": {"message": "Unknown image model"}})
            if getattr(self, "squares_only", False) and size:
                return httpx.Response(400, json={"error": "size"})
            if getattr(self, "refusal", None):
                return httpx.Response(self.refusal[0], json={"error": {"message": self.refusal[1]}})
            made = tuple(map(int, size.split("x"))) if model in main.SHAPED else (1024, 1024)
            return httpx.Response(200, json={"data":[{"b64_json":base64.b64encode(png(*made)).decode()}]})
        if path in ("/api/chat", "/api/generate"):
            self.assertEqual(json.loads(request.content)["model"], getattr(self, "selected", main.MODEL))
        if path == "/v1/models":
            return httpx.Response(200, json={"data": [{"id": "a"}, {"id": "b"}]})
        if path == "/v1/chat/completions":
            self.assertEqual(json.loads(request.content)["model"], "b")
            return httpx.Response(200, json={"choices": [{"message": {"content": '{"prompt":"city lights"}'}}]})
        if path == "/api/chat":
            return httpx.Response(200, json={"message": {"content": '{"prompt":"city lights"}'}})
        if path == "/api/ps":
            return httpx.Response(503 if self.ps_unavailable else 200, json={"models": []})
        if path == "/prompt":
            self.graph = json.loads(request.content)["prompt"]
            return httpx.Response(200, json={"prompt_id": "pid"})
        if path == "/history/pid":
            if getattr(self, "pending", False):
                return httpx.Response(200, json={})
            key = "images" if self.image else "audio"
            item = {"filename": "output", "subfolder": "", "type": "output"}
            return httpx.Response(200, json={"pid": {"outputs": {"13": {key: [item]}}}})
        if path == "/view":
            return httpx.Response(200, content=png(*getattr(self, "made", (64, 64))) if self.image else audio_fixture())
        self.assertIn(path, ["/api/generate", "/free", "/queue", "/interrupt"])
        return httpx.Response(200, json={})

    def test_cloud(self):
        self.assertEqual(self.client.get("/api/models").json()["models"], ["a", "b"])
        r = self.client.post("/api/refine", json=dict(self.req, llm="api", provider="b"))
        self.assertEqual(r.json()["parts"][0]["text"], "city lights")
        self.assertNotIn("/prompt", self.calls)

    def test_refining_with_random_parts(self):
        told = []
        answer = "A fox in a {snowy|misty|sunny} forest"
        async def post(client, url, **kwargs):
            told.append(kwargs["json"])
            return httpx.Response(200, json={"choices": [{"message": {"content": json.dumps({"prompt": answer})}}]})
        with patch.object(main, "post", post):
            r = self.client.post("/api/refine", json=dict(self.req, llm="api", provider="b", style="random"))
            self.assertEqual(r.json()["parts"][0]["text"], answer)
            self.assertIn("curly braces", told[0]["messages"][0]["content"])
            self.client.post("/api/refine", json=dict(self.req, llm="api", provider="b"))
            self.assertNotIn("curly braces", told[1]["messages"][0]["content"])
            self.assertNotIn("style", json.loads(told[1]["messages"][1]["content"]))
        self.assertEqual(self.client.post("/api/refine", json=dict(self.req, llm="api", style="wild")).status_code, 422)

    def test_automatic_refiner_without_advertised_chat(self):
        def ask(names):
            used = []
            async def post(client, url, **kwargs):
                used.append(kwargs["json"]["model"])
                return httpx.Response(200, json={"choices": [{"message": {"content": '{"prompt": "x"}'}}]})
            entries = {"entries": [{"id": n, "capabilities": []} for n in names]}
            with patch.object(main, "post", post), patch.object(main, "models", AsyncMock(return_value=entries)):
                status = self.client.post("/api/refine", json=dict(self.req, llm="api")).status_code
            return status, used
        self.assertEqual(ask(["flux-1", "llama-3", "auto"]), (200, ["auto"]))
        self.assertEqual(ask(["flux-1", "whisper-1", "llama-3"]), (200, ["llama-3"]))
        self.assertEqual(ask(["flux-1"]), (422, []))

    def test_local_review_then_render(self):
        self.assertEqual(self.client.post("/api/refine", json=dict(self.req, llm="local")).status_code, 200)
        self.assertEqual(self.calls, ["/queue", "/free", "/api/chat", "/api/generate", "/api/ps"])
        r = self.client.post("/api/generate", json=dict(self.req, refined="edited", seed=12))
        self.assertEqual(r.status_code, 200, r.text)
        self.assertEqual(self.graph["2"]["inputs"]["text"], "edited")
        self.assertEqual(self.graph["8"]["inputs"]["noise_seed"], 12)
        self.assertEqual(self.client.get(r.json()["mediaUrl"]).headers["content-type"], "image/png")

    def test_failed_unload_blocks_render(self):
        self.ps_unavailable = True
        self.assertEqual(self.client.post("/api/refine", json=dict(self.req, llm="local")).status_code, 503)
        r = self.client.post("/api/generate", json=dict(self.req, refined="edited", seed=12))
        self.assertEqual(r.status_code, 503)
        self.assertNotIn("/prompt", self.calls)
        self.ps_unavailable = False
        resumed = self.client.post("/api/generate", json=dict(self.req, refined="edited", seed=12))
        self.assertEqual(resumed.status_code, 200)
        self.assertEqual(self.calls.count("/api/chat"), 1)

    def test_audio(self):
        self.image = False
        r = self.client.post("/api/generate", json=dict(kind="music", modelId="ace-step",
            seed=5, prompt="song", refined="soft", lyrics="edited", settings={"language":"Hindi"}))
        self.assertEqual(self.graph["2"]["inputs"]["language"], "hi")
        self.assertEqual(self.graph["2"]["inputs"]["lyrics"], "edited")
        self.assertEqual(self.client.get(r.json()["mediaUrl"]).content, audio_fixture())

    def test_validation(self):
        r = self.client.post("/api/generate", json=dict(self.req, photoMode="merge", refined="a", seed=2))
        self.assertEqual(r.status_code, 422)
        self.assertEqual(self.calls, [])

    def test_discovery_and_model_selection(self):
        with patch.object(main.catalog, "device", return_value={"ram": 16}):
            data = self.client.get("/api/models/local").json()
        self.assertEqual(data["device"]["vram"], 6)
        self.assertEqual([m["kind"] for m in data["models"]], ["llm","image","music"])
        self.selected = data["models"][0]["id"]
        r = self.client.post("/api/refine", json=dict(self.req, llm="local", provider=self.selected))
        self.assertEqual(r.status_code, 200)
        r = self.client.post("/api/generate", json=dict(self.req, modelId=data["models"][1]["id"], refined="city", seed=8))
        self.assertEqual(r.status_code, 200)
        self.assertEqual(self.graph["1"]["inputs"]["ckpt_name"], "custom.safetensors")
        self.assertEqual(self.graph["4"]["class_type"], "EmptyLatentImage")

    def test_stale_models(self):
        r = self.client.post("/api/refine", json=dict(self.req, llm="local", provider="removed"))
        self.assertEqual(r.status_code, 422)
        r = self.client.post("/api/generate", json=dict(self.req, modelId="comfy:removed", refined="city", seed=8))
        self.assertEqual(r.status_code, 422)
        self.assertNotIn("/prompt", self.calls)

    def test_cloud_without_local_services(self):
        r = self.client.post("/api/generate", json=dict(self.req, modelId="cloud:art", refined="city", seed=8))
        self.assertEqual(r.status_code, 200)
        self.assertEqual(self.calls, ["/v1/images/generations"])
        self.assertEqual(self.client.get(r.json()["mediaUrl"]).headers["content-type"], "image/png")

    def test_installed_workflow(self):
        folder = Path(self.temp.name)
        with patch.object(main.catalog, "WORKFLOWS", folder):
            graph = {"22":{"class_type":"CLIPTextEncode","inputs":{"text":"$prompt"}},
                     "13":{"class_type":"SaveImage","inputs":{}}}
            (folder/"custom.json").write_text(json.dumps(graph))
            r = self.client.post("/api/generate", json=dict(self.req, modelId="workflow:custom", refined="edited", seed=8))
            self.assertEqual(r.status_code, 200)
            self.assertEqual(self.graph["22"]["inputs"]["text"], "edited")
            r = self.client.post("/api/generate", json=dict(self.req, modelId="workflow:../other", refined="edited", seed=8))
            self.assertEqual(r.status_code, 422)

    def picture(self, **changes):
        r = self.client.post("/api/generate", json=dict(self.req, refined="city", seed=8) | changes)
        self.assertEqual(r.status_code, 200, r.text)
        return Image.open(io.BytesIO(self.client.get(r.json()["mediaUrl"]).content)).size

    def test_sizes(self):
        shape = lambda w, h: {"settings": {"resolution": f"{w} × {h}"}}
        node = lambda key: (self.graph[key]["inputs"]["width"], self.graph[key]["inputs"]["height"])
        # HiDream draws up to four megapixels, larger is enlarged.
        self.assertEqual(self.picture(**shape(1920, 1080)), (1920, 1080))
        self.assertEqual(node("5"), (1920, 1088))
        self.assertEqual(self.picture(**shape(3840, 2160)), (3840, 2160))
        self.assertLess(node("5")[0] * node("5")[1], 4.3e6)
        # SD 1.x starts small and is drawn again larger, SDXL starts at a megapixel.
        sd = dict(modelId="comfy:custom.safetensors")
        self.assertEqual(self.picture(**sd, **shape(1080, 1920)), (1080, 1920))
        self.assertLess(max(node("4")), 850)
        self.assertEqual(node("7"), (768, 1344))
        self.assertEqual(self.graph["6"]["inputs"]["samples"], ["8", 0])
        self.assertEqual(self.picture(**sd, **shape(480, 480)), (480, 480))
        self.assertNotIn("7", self.graph)
        xl = main.sd_graph(main.Generation(**self.req, refined="a", seed=1, **shape(3840, 2160)), "sd_xl_base.safetensors")
        self.assertEqual((xl["4"]["inputs"]["width"], xl["4"]["inputs"]["height"]), (1344, 768))
        self.assertNotIn("7", xl)
        # Both passes fill one progress bar.
        self.picture(**sd, **shape(1080, 1920))
        main.progress.follow("two", self.graph, {"type": "progress", "data": {"node": "8", "value": 9, "max": 18}})
        self.assertEqual(main.progress.JOBS["two"], {"stage": "creating", "value": 45, "max": 54})
        # Cloud: the shape at one megapixel, or a square when the provider makes nothing else.
        self.assertEqual(self.picture(modelId="cloud:art", **shape(2560, 1440)), (2560, 1440))
        self.squares_only = True
        self.assertEqual(self.picture(modelId="cloud:art", **shape(2560, 1440)), (2560, 1440))
        self.assertEqual(self.asked, [("art", "1344x768"), ("art", "1344x768"), ("art", None)])
        for bad in ["100 × 100", "9999 × 9999", "wide"]:
            r = self.client.post("/api/generate", json=dict(self.req, refined="a", seed=1, settings={"resolution": bad}))
            self.assertEqual(r.status_code, 422)

    def test_automatic_cloud_model_draws_the_shape(self):
        wide, tall = ({"modelId": "cloud:", "settings": {"resolution": r}} for r in ("1280 × 720", "1080 × 1920"))
        self.shaped = [main.SHAPED[1]]
        self.assertEqual(self.picture(**wide), (1280, 720))
        self.assertEqual(self.picture(**tall), (1080, 1920))
        self.assertEqual(self.asked[:2], [("flux-2-klein-4b", "1344x768"), ("flux-2-klein-9b", "1344x768")])
        self.assertEqual(self.asked[3], ("flux-2-klein-9b", "768x1344"))
        # None of them there: one square, trimmed. No second one is paid for.
        self.shaped, self.asked = [], []
        self.assertEqual(self.picture(**wide), (1280, 720))
        self.assertEqual([m for m, _ in self.asked], ["flux-2-klein-4b", "flux-2-klein-9b", "lucid-origin", "auto"])
        self.asked = []
        self.assertEqual(self.picture(modelId="cloud:", settings={"resolution": "1080 × 1080"}), (1080, 1080))
        self.assertEqual(self.asked, [("auto", "1024x1024")])

    def test_cloud_says_why_it_failed(self):
        for status, said, tries in [(400, "Safety policy", 1), (429, "daily quota", 1),
                                   (400, "unsupported size", 2), (502, "no usable keys", 1)]:
            self.refusal, self.asked = (status, said), []
            r = self.client.post("/api/generate", json=dict(self.req, modelId="cloud:", refined="city", seed=8))
            self.assertEqual(r.status_code, 429 if status == 429 else 502)
            self.assertNotIn(said, r.text)
            self.assertEqual(len(self.asked), tries)
            self.assertTrue(r.json()["error"]["requestId"])

    def test_music_through_the_gateway(self):
        req = dict(kind="music", modelId="cloud:", prompt="song", refined="soft", seed=5, settings={"length": 30})
        seen = []
        def reply(request):
            if request.url.path.endswith("/models"):
                return httpx.Response(200, json={"data": [{"id": "reader", "capabilities": ["speech"]},
                                                          {"id": "composer", "capabilities": ["music"]}]})
            seen.append((request.url.path, json.loads(request.content)))
            return httpx.Response(200, content=self.audio)
        self.audio = audio_fixture()
        self.handler = reply
        r = self.client.post("/api/generate", json=req)
        self.assertEqual(r.status_code, 200, r.text)
        self.assertEqual(r.json()["model"], "composer")
        self.assertIsNone(r.json()["effectiveSeed"])
        self.assertEqual(seen[0][0], "/v1/music/generations")
        self.assertEqual(seen[0][1]["duration"], 30)
        self.assertEqual(self.client.get(r.json()["mediaUrl"]).content, self.audio)
        with patch.dict(main.MODEL_ROUTES, {"other": {"endpoint": "/audio/speech", "capabilities": ["music"]}}):
            self.assertEqual(self.client.post("/api/generate", json=req | {"modelId": "cloud:other"}).status_code, 200)
            self.assertEqual(seen[-1][0], "/v1/audio/speech")
        self.audio = b"fLaC"
        self.assertEqual(self.client.post("/api/generate", json=req).status_code, 502)

    def test_length_and_formats(self):
        def flac(seconds, rate=44100):
            out = io.BytesIO()
            formats.soundfile.write(out, formats.numpy.full((seconds * rate, 2), .5, "float32"), rate, format="FLAC")
            return out.getvalue()
        length = lambda data: formats.soundfile.info(io.BytesIO(data)).duration
        self.assertEqual(length(formats.fit(flac(9), 3)), 3)
        short = flac(3)
        self.assertIs(formats.fit(short, 3), short)
        with self.assertRaises(ValueError):
            formats.fit(b"fLaCbroken", 3)
        song, picture = "0" * 8 + "-0000-4000-8000-" + "1" * 12, "0" * 8 + "-0000-4000-8000-" + "2" * 12
        (Path(self.temp.name)/f"{song}.flac").write_bytes(short)
        (Path(self.temp.name)/f"{picture}.png").write_bytes(png(64, 48))
        get = lambda uid, kind: self.client.get(f"/api/media/{uid}", params={"format": kind})
        for kind in ("mp3", "wav", "flac"):
            r = get(song, kind)
            self.assertEqual(r.headers["content-type"], formats.MIME["." + kind])
            self.assertEqual(formats.suffix(r.content), "." + kind)
            self.assertAlmostEqual(length(r.content), 3, delta=.1)
        for kind, name in (("png", "PNG"), ("jpg", "JPEG"), ("webp", "WEBP")):
            with Image.open(io.BytesIO(get(picture, kind).content)) as image:
                self.assertEqual((image.format, image.size), (name, (64, 48)))
        self.assertEqual(get(song, "jpg").status_code, 422)
        self.assertEqual(get(picture, "mp3").status_code, 422)
        self.assertEqual(get(song, "exe").status_code, 422)
        graph = {"1": {"class_type": "EmptyAceStep1.5LatentAudio", "inputs": {"seconds": 180}},
                 "2": {"class_type": "TextEncodeAceStepAudio1.5", "inputs": {"duration": 180.0, "tags": "$prompt", "bpm": 120}}}
        req = main.Generation(kind="music", modelId="workflow:x", prompt="a", refined="b", seed=1, settings={"length": 60})
        main.catalog.bind(graph, req)
        self.assertEqual((graph["1"]["inputs"]["seconds"], graph["2"]["inputs"]), (60, {"duration": 60, "tags": "b", "bpm": 120}))

    def test_updated_files_end_the_api(self):
        fresh, ended = main.fresh, []
        self.assertTrue(self.client.get("/api/health").json()["current"])
        self.assertEqual(self.client.get("/api/models/local").json()["version"], fresh.VERSION)
        with patch.object(fresh, "stamp", lambda: {"new": 1}):
            self.assertFalse(self.client.get("/api/health").json()["current"])
            with patch.object(fresh, "busy", 1), self.assertRaises(TimeoutError):
                asyncio.run(asyncio.wait_for(fresh.watch(ended.append, .01), .2))
            asyncio.run(asyncio.wait_for(fresh.watch(ended.append, .01), 2))
        self.assertEqual(ended, [fresh.AGAIN])
        with self.assertRaises(TimeoutError):
            asyncio.run(asyncio.wait_for(fresh.watch(ended.append, .01), .2))

    def test_setup(self):
        env = Path(self.temp.name)/".env"
        self.enterContext(patch.object(main.setup, "use_vault", return_value=False))
        env.write_text("# mine\nOLLAMA_MODEL=small:2b\nFASTLLM_KEY=old\n")
        seen = []
        def reply(request):
            seen.append(str(request.url))
            if request.url.port == 31415 and request.url.path == "/v1/models":
                key = request.headers.get("authorization", "")
                if key != "Bearer freellmapi-good":
                    return httpx.Response(401, json={"error": {"type": "authentication_error"}})
                return httpx.Response(200, json={"data": [{"id": "auto"}] + [{"id": "flux"}] * self.providers})
            if request.url.port == 8001 and request.url.path == "/system_stats":
                return httpx.Response(200, json={"devices": []})
            raise httpx.ConnectError("closed", request=request)
        self.handler, self.providers = reply, 0
        with patch.object(main.setup, "FILE", env), patch.multiple(
                main, GATEWAY="http://127.0.0.1:3001/v1", KEY=None, AUTH={}, COMFY="http://127.0.0.1:8188"):
            now = self.client.get("/api/setup").json()
            self.assertEqual(now["gateway"], {"state": "closed", "key": False, "end": "", "found": "http://127.0.0.1:31415"})
            self.assertEqual(now["comfy"], {"ok": False, "found": "http://127.0.0.1:8001"})
            for bad, words in [("cfut_abcdefgh123", "Cloudflare"), ("freellmapi-wrong", "did not accept"), ("a b\nX=1", "does not look")]:
                r = self.client.post("/api/setup", json={"operation":"set_gateway_key", "key": bad, "destination":"http://127.0.0.1:31415"})
                self.assertEqual(r.status_code, 422)
                self.assertIn(words, r.json()["detail"])
            self.assertIn("FASTLLM_KEY=old", env.read_text())
            r = self.client.post("/api/setup", json={"operation":"set_gateway_key", "key": " freellmapi-good ", "destination":"http://127.0.0.1:31415"})
            self.assertEqual(r.json()["gateway"], {"state": "empty", "key": True, "end": "good", "found": "http://127.0.0.1:31415"})
            self.assertNotIn("freellmapi-good", r.text)
            self.providers = 1
            main.setup_cache.clear()
            self.assertEqual(self.client.get("/api/setup").json()["gateway"]["state"], "ok")
            self.assertEqual(self.client.get("/api/models").json()["models"], ["auto", "flux"])
            self.assertTrue(self.client.post("/api/setup", json={"operation":"connect_comfy"}).json()["comfy"]["ok"])
            text = env.read_text()
            for line in ["# mine", "OLLAMA_MODEL=small:2b", "FASTLLM_URL=http://127.0.0.1:31415/v1", "FASTLLM_KEY=freellmapi-good", "COMFY_URL=http://127.0.0.1:8001"]:
                self.assertIn(line, text.splitlines())
            self.assertNotIn("old", text)
            self.assertFalse(self.client.post("/api/setup", json={"operation":"remove_gateway_key"}).json()["gateway"]["key"])
            self.assertNotIn("FASTLLM_KEY", env.read_text())
            r = self.client.post("/api/setup", json={"key": "freellmapi-good"}, headers={"Origin": "http://evil.example"})
            self.assertEqual(r.status_code, 403)

    def test_every_installed_model_can_run(self):
        """Installing a music model must not take the image ones away, whole or in parts."""
        shelf = {"CheckpointLoaderSimple": ("ckpt_name", ["flux1-dev-fp8.safetensors", "ace_step_1.5_turbo.safetensors", "sd_xl_base_1.0.safetensors", "wan2.2_t2v.safetensors"]),
                 "UNETLoader": ("unet_name", ["z_image_turbo_bf16.safetensors", "acestep_v1.5_turbo.safetensors", "qwen_image_fp8.safetensors"]),
                 "CLIPLoader": ("clip_name", ["qwen_0.6b_ace15.safetensors", "qwen_1.7b_ace15.safetensors", "qwen_3_4b.safetensors", "umt5_xxl.safetensors"]),
                 "VAELoader": ("vae_name", ["ace_1.5_vae.safetensors", "ae.safetensors"])}
        graphs, lacks = [], set()
        async def comfy(client, url):
            name = url.rsplit("/", 1)[-1]
            if name == "system_stats":
                return {}
            if name in lacks:
                return {}
            key, files = shelf.get(name, ("", []))
            spec = {key: ["COMBO", {"options": files}]} if name == "VAELoader" else {key: [files]}
            if name == "ModelSamplingAuraFlow":
                spec = {"model": ["MODEL"], "sampling": ["COMBO", {"default": "flow"}]}
            return {name: {"input": {"required": spec}}}
        def handler(request):
            if request.url.path == "/prompt":
                graphs.append(json.loads(request.content)["prompt"])
                return httpx.Response(400, json={"error": {"message": "x"}, "node_errors": {"1": {"class_type": "KSampler", "errors": [{"message": "Value not in list", "details": "sampler_name"}]}}})
            return httpx.Response(200, json={"models": []})
        self.handler = handler
        client = httpx.AsyncClient()
        async def one(uid, kind):
            req = main.Generation(**self.req | dict(kind=kind, modelId=uid), refined="a", seed=1)
            with self.assertRaises(main.HTTPException) as caught:
                await main.render(client, req)
            return caught.exception.detail
        with patch.object(main.catalog, "read", comfy):
            files = asyncio.run(main.catalog.installed(client, "http://x"))
            rows = {r["name"]: r for r in main.catalog.rows(files)}
            self.assertEqual({n for n, r in rows.items() if r["workflow"] != "unsupported" and r["kind"] == "image"},
                             {"flux1-dev-fp8.safetensors", "sd_xl_base_1.0.safetensors", "z_image_turbo_bf16.safetensors"})
            self.assertEqual({n for n, r in rows.items() if r["workflow"] != "unsupported" and r["kind"] == "music"},
                             {"ace_step_1.5_turbo.safetensors", "acestep_v1.5_turbo.safetensors"})
            self.assertIn("videos", rows["wan2.2_t2v.safetensors"]["why"])
            self.assertIn("vae/qwen_image_vae.safetensors", rows["qwen_image_fp8.safetensors"]["why"])
            for row in rows.values():
                if row["workflow"] == "unsupported":
                    self.assertIn("cannot run yet", asyncio.run(one(row["id"], row["kind"])))
                    continue
                self.assertIn("ComfyUI rejected the workflow", asyncio.run(one(row["id"], row["kind"])))
                graph = graphs.pop()
                for node in graph.values():  # every wire leads to a node that is there
                    self.assertTrue(all(v[0] in graph for v in node["inputs"].values() if isinstance(v, list)))
                self.assertIn(row["name"], [v for v in graph["1"]["inputs"].values()])
                if "z_image" in row["name"]:
                    self.assertEqual(graph["30"]["inputs"], {"clip_name": "qwen_3_4b.safetensors", "type": "lumina2"})
                    self.assertEqual(graph["4"]["inputs"]["sampling"], "flow")
            lacks.add("ModelSamplingAuraFlow")
            self.assertIn("Update ComfyUI", asyncio.run(one("unet:z_image_turbo_bf16.safetensors", "image")))
        self.assertIn("ran out of memory", main.broke({"status": {"messages": [["execution_error", {"exception_message": "Allocation on device"}]]}}))

    def test_progress(self):
        graph = {"1": {"class_type": "CheckpointLoaderSimple"}, "2": {"class_type": "CLIPTextEncode"},
                 "4": {"class_type": "EmptyLatentImage"}, "8": {"class_type": "KSampler"}, "9": {"class_type": "VAEDecode"}}
        main.jobs.records["job"] = main.jobs.Record("job", "fixture", "local")
        def seen(kind, **data):
            main.progress.follow("job", graph, {"type": kind, "data": data})
            return self.client.get("/api/progress/job").json()
        self.assertEqual(self.client.get("/api/progress/nothing").status_code, 404)
        self.assertEqual(seen("executing", node="1")["stage"], "loading")
        self.assertEqual(seen("executing", node="2")["stage"], "reading")
        self.assertEqual(seen("executing", node="4")["stage"], "reading")
        self.assertEqual(seen("progress", node="8", value=7, max=28), {"stage": "creating", "value": 7, "max": 28})
        self.assertEqual(seen("executing", node="8")["value"], 7)
        self.assertEqual(seen("executing", node="9")["stage"], "finishing")
        self.assertEqual(seen("executing", node=None)["stage"], "finishing")

    def test_generation_works_without_the_progress_stream(self):
        with patch.object(main, "COMFY", "http://127.0.0.1:9"):
            r = self.client.post("/api/generate", json=dict(self.req, refined="city", seed=8, jobId="quiet"))
        self.assertEqual(r.status_code, 200, r.text)
        self.assertEqual(self.client.get("/api/progress/quiet").json()["stage"], "succeeded")

    def test_cancel_reaches_comfyui(self):
        self.pending = True
        body = json.dumps(dict(self.req, refined="city", seed=8)).encode()
        scope = {"type": "http", "asgi": {"version": "3.0"}, "http_version": "1.1", "method": "POST", "scheme": "http",
                 "path": "/api/generate", "raw_path": b"/api/generate", "query_string": b"", "root_path": "",
                 "headers": [(b"host", b"localhost"), (b"content-type", b"application/json")],
                 "client": ("127.0.0.1", 1), "server": ("localhost", 80)}
        incoming = [{"type": "http.request", "body": body, "more_body": False}]

        async def receive():
            # The browser goes away as soon as the prompt has been submitted.
            while not incoming and "/history/pid" not in self.calls:
                await asyncio.sleep(.01)
            return incoming.pop() if incoming else {"type": "http.disconnect"}

        async def send(message):
            pass

        asyncio.run(asyncio.wait_for(main.app(scope, receive, send), 10))
        self.assertEqual(self.calls[-2:], ["/queue", "/interrupt"])

    def test_guard(self):
        self.assertEqual(self.client.get("/api/health", headers={"origin": "http://elsewhere.test"}).status_code, 403)
        self.assertEqual(self.client.get("/api/health", headers={"origin": "http://localhost:1420"}).status_code, 200)
        r = self.client.post("/api/refine", content=b"{}", headers={"content-length": "30000001"})
        self.assertEqual(r.status_code, 413)
