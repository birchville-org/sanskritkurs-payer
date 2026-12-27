#!/usr/bin/env python3
"""Unit tests for the Sanskritkurs Payer translation pipeline, fallbacks, config, and scope filtering."""

import json
import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import MagicMock, patch

ROOT = Path(__file__).resolve().parents[2]
SCRIPTS_DIR = ROOT / "scripts"
if str(SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPTS_DIR))

from translation import config, client  # noqa: E402
import generate_report  # noqa: E402


class _FakeHttpResponse:
    def __init__(self, payload: dict):
        self._body = json.dumps(payload).encode("utf-8")

    def read(self):
        return self._body

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc, tb):
        return False


class TestConfigAndScoping(unittest.TestCase):
    def test_no_hardcoded_deepl_key_and_env_loader_precedence(self):
        cfg_src = (SCRIPTS_DIR / "translation" / "config.py").read_text(encoding="utf-8")
        self.assertNotRegex(cfg_src, r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}:fx")
        self.assertNotRegex(cfg_src, r'DEEPL_API_KEY\s*=\s*os\.environ\.get\(\s*"DEEPL_API_KEY"\s*,\s*"[^"]+"\s*\)')

        if not os.environ.get("GEMINI_MODEL"):
            self.assertEqual(config.GEMINI_MODEL, "gemini-4-hydrogen")
            self.assertEqual(
                config.GEMINI_FALLBACK_MODELS,
                ["gemini-4-hydrogen", "gemini-3.8-flash", "gemini-flash-latest"],
            )

        with tempfile.TemporaryDirectory() as tmpdir:
            env1 = Path(tmpdir) / ".env"
            env2 = Path(tmpdir) / ".env.local"
            env1.write_text('PAYER_TEST_KEY="from_repo_env"\nPAYER_PRESET="should_not_override"\n', encoding="utf-8")
            env2.write_text("export PAYER_TEST_KEY='from_user_env'\nPAYER_SECOND='from_user_env'\n", encoding="utf-8")

            with patch.dict(os.environ, {"PAYER_PRESET": "from_shell"}, clear=False):
                os.environ.pop("PAYER_TEST_KEY", None)
                os.environ.pop("PAYER_SECOND", None)
                config._load_env_file(str(env1))
                config._load_env_file(str(env2))
                self.assertEqual(os.environ["PAYER_PRESET"], "from_shell")
                self.assertEqual(os.environ["PAYER_TEST_KEY"], "from_repo_env")
                self.assertEqual(os.environ["PAYER_SECOND"], "from_user_env")
                os.environ.pop("PAYER_TEST_KEY", None)
                os.environ.pop("PAYER_SECOND", None)

    def test_generate_report_scopes_to_active_locales_by_default(self):
        sample_map = [
            ('de', 'Deutsch', '🇩🇪'),
            ('en', 'English', '🇬🇧'),
            ('it', 'Italiano', '🇮🇹'),
        ]

        def fake_queue(lang_code):
            if lang_code == 'it':
                return [('lektion01.md', 'Fehlt (neu)')]
            return []

        with patch.object(generate_report, "LANG_MAP", sample_map), \
             patch.object(generate_report, "get_active_locales", return_value=["de", "en"]), \
             patch.object(generate_report, "get_translation_queue", side_effect=fake_queue):
            default_top = generate_report.get_top_unfinished_language()
            all_top = generate_report.get_top_unfinished_language(include_archived=True)

        self.assertEqual(default_top, "ALL_FINISHED")
        self.assertEqual(all_top, "it")


class TestClientFallbacksAndLocalAuth(unittest.TestCase):
    def _mock_local_proc(self, payload: dict):
        proc = MagicMock()
        proc.returncode = 0
        proc.stdout = json.dumps(payload)
        proc.stderr = ""
        return proc

    def test_local_auth_error_fails_fast_without_cloud_fallback(self):
        auth_err_payload = {
            "error": {
                "message": "Invalid API key",
                "type": "authentication_error",
                "param": None,
                "code": None,
            }
        }
        with patch.object(config, "LOCAL_API_KEY", ""), \
             patch.object(client.subprocess, "run", return_value=self._mock_local_proc(auth_err_payload)) as mock_run, \
             patch.object(client, "_run_cloud_fallbacks") as mock_cloud, \
             patch.object(client.time, "sleep") as mock_sleep:
            out, _ = client.translate_text("Der Schüler lernt संस्कृतम्.", "en")

        self.assertTrue(out.startswith("ERROR:"))
        self.assertIn("NYX_API_KEY", out)
        self.assertEqual(mock_run.call_count, 1)
        sent_cmd = mock_run.call_args[0][0]
        self.assertFalse(any(arg.startswith("Authorization:") for arg in sent_cmd))
        mock_cloud.assert_not_called()
        mock_sleep.assert_not_called()

    def test_local_qc_failure_escalates_to_gemini_direct_and_restores_tokens(self):
        src = (
            "::: indent\n"
            "rāmaṃ namāmi\n"
            "1. Der Schüler lernt [[br]] संस्कृतम्.\n"
            ":::"
        )
        bad_local_resp = {
            "choices": [{
                "message": {
                    "content": (
                        "[L0] ⟨STRUCT_0⟩\n"
                        "[L1] ⟨IAST_L_0⟩\n"
                        "[L2] 1. Der der die das ist und wird ⟨BR⟩.\n"
                        "[L3] ⟨STRUCT_1⟩"
                    )
                }
            }]
        }
        good_gemini_resp = {
            "candidates": [{
                "content": {
                    "parts": [{
                        "text": (
                            "[L0] ⟨STRUCT_0⟩\n"
                            "[L1] ⟨IAST_L_0⟩\n"
                            "[L2] 1. The student learns ⟨BR⟩ ⟨DEVA_0⟩.\n"
                            "[L3] ⟨STRUCT_1⟩"
                        )
                    }]
                }
            }]
        }

        with patch.object(config, "GEMINI_API_KEY", "test-gem-key"), \
             patch.object(client.subprocess, "run", return_value=self._mock_local_proc(bad_local_resp)) as mock_local, \
             patch.object(client.urllib.request, "urlopen", return_value=_FakeHttpResponse(good_gemini_resp)) as mock_url:
            out, _ = client.translate_text(src, "en")

        self.assertEqual(mock_local.call_count, 2)
        self.assertEqual(mock_url.call_count, 1)
        req_sent = mock_url.call_args[0][0]
        self.assertEqual(req_sent.get_header("X-goog-api-key"), "test-gem-key")
        self.assertIn("::: indent", out)
        self.assertIn("rāmaṃ namāmi", out)
        self.assertIn("[[br]]", out)
        self.assertIn("संस्कृतम्", out)

    def test_gemini_failure_empty_deepl_escalates_to_claude_sonnet_5(self):
        src = "1. Der Schüler lernt संस्कृतम्."
        bad_local = {"choices": [{"message": {"content": "[L0] 1. Der und die Schüler."}}]}

        claude_ok = {"content": [{"type": "text", "text": "[L0] 1. The pupil studies ⟨DEVA_0⟩."}]}

        def fake_urlopen(req, timeout=120):
            url = req.full_url
            if "generativelanguage.googleapis.com" in url:
                return _FakeHttpResponse({"candidates": []})
            if "api.anthropic.com" in url:
                return _FakeHttpResponse(claude_ok)
            raise AssertionError(f"Unexpected URL called: {url}")

        with patch.object(config, "GEMINI_API_KEY", "test-gem-key"), \
             patch.object(config, "DEEPL_API_KEY", ""), \
             patch.object(config, "ANTHROPIC_API_KEY", "test-ant-key"), \
             patch.object(client.subprocess, "run", return_value=self._mock_local_proc(bad_local)), \
             patch.object(client.urllib.request, "urlopen", side_effect=fake_urlopen) as mock_url:
            out, _ = client.translate_text(src, "en")

        called_urls = [c[0][0].full_url for c in mock_url.call_args_list]
        self.assertFalse(any("deepl.com" in u for u in called_urls))
        self.assertTrue(any("api.anthropic.com" in u for u in called_urls))
        self.assertEqual(out, "1. The pupil studies संस्कृतम्.")

    def test_gemini_429_503_failover_chain_and_thinking_filter(self):
        src = "1. Der Schüler lernt संस्कृतम्."
        bad_local = {"choices": [{"message": {"content": "[L0] 1. Der und die Schüler."}}]}
        ok_gem_latest = {
            "candidates": [{
                "content": {
                    "parts": [
                        {"thought": True, "text": "Reasoning scratchpad that must be ignored."},
                        {"text": "[L0] 1. The student learns ⟨DEVA_0⟩."},
                    ]
                }
            }]
        }
        called_urls = []
        captured_payloads = []

        def fake_urlopen(req, timeout=120):
            called_urls.append(req.full_url)
            captured_payloads.append(json.loads(req.data.decode("utf-8")))
            if "/gemini-4-hydrogen:generateContent" in req.full_url:
                raise RuntimeError("HTTP Error 429: Too Many Requests")
            if "/gemini-3.8-flash:generateContent" in req.full_url:
                raise RuntimeError("HTTP Error 503: Service Unavailable")
            if "/gemini-flash-latest:generateContent" in req.full_url:
                return _FakeHttpResponse(ok_gem_latest)
            raise AssertionError(f"Unexpected URL called: {req.full_url}")

        with patch.object(config, "GEMINI_API_KEY", "test-gem-key"), \
             patch.object(config, "GEMINI_MODEL", "gemini-4-hydrogen"), \
             patch.object(config, "GEMINI_API_URL", "https://generativelanguage.googleapis.com/v1beta/models/gemini-4-hydrogen:generateContent"), \
             patch.object(config, "GEMINI_FALLBACK_MODELS", ["gemini-4-hydrogen", "gemini-3.8-flash", "gemini-flash-latest"]), \
             patch.object(client.subprocess, "run", return_value=self._mock_local_proc(bad_local)), \
             patch.object(client.urllib.request, "urlopen", side_effect=fake_urlopen):
            out, _ = client.translate_text(src, "en")

        self.assertEqual(out, "1. The student learns संस्कृतम्.")
        self.assertNotIn("Reasoning scratchpad", out)
        self.assertEqual(len(called_urls), 3)
        self.assertIn("gemini-4-hydrogen", called_urls[0])
        self.assertIn("gemini-3.8-flash", called_urls[1])
        self.assertIn("gemini-flash-latest", called_urls[2])
        for payload in captured_payloads:
            self.assertEqual(payload["generationConfig"]["thinkingConfig"], {"thinkingLevel": "low"})

    def test_deepl_missing_devanagari_rejected_and_claude_exception_no_unbound_local(self):
        src = "1. Der Schüler lernt संस्कृतम्."
        bad_local = {"choices": [{"message": {"content": "[L0] 1. Der und die Schüler."}}]}
        deepl_dropped_deva = {"translations": [{"text": "1. The student learns."}]}

        def fake_urlopen(req, timeout=120):
            url = req.full_url
            if "deepl" in url:
                return _FakeHttpResponse(deepl_dropped_deva)
            if "api.anthropic.com" in url:
                raise RuntimeError("Simulated HTTP 503")
            raise AssertionError(f"Unexpected URL called: {url}")

        with patch.object(config, "GEMINI_API_KEY", ""), \
             patch.object(config, "DEEPL_API_KEY", "test-deepl-key"), \
             patch.object(config, "ANTHROPIC_API_KEY", "test-ant-key"), \
             patch.object(client.subprocess, "run", return_value=self._mock_local_proc(bad_local)), \
             patch.object(client.urllib.request, "urlopen", side_effect=fake_urlopen):
            out, _ = client.translate_text(src, "en")

        self.assertTrue(out.startswith("ERROR:"))
        self.assertIn("Simulated HTTP 503", out)


if __name__ == "__main__":
    unittest.main()
