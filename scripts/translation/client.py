"""
LLM Client, API communication, TPS performance monitoring, auto-restart triggers, and Lingua language detection.
"""

import os
import sys
import re
import time
import json
import urllib.request
import urllib.parse
import subprocess
from . import config
from .config import API_URL, MODEL, LANG_NAMES
from .protector import (
    protect_devanagari, restore_devanagari,
    protect_iast_lines, restore_iast_lines,
    protect_br, restore_br,
    protect_structure, restore_structure
)

try:
    from lingua import Language, LanguageDetectorBuilder
    _LINGUA_DETECTOR = LanguageDetectorBuilder.from_all_languages().with_low_accuracy_mode().build()
except Exception:
    _LINGUA_DETECTOR = None


def _is_local_url(url: str) -> bool:
    u = url or ""
    return any(h in u for h in ("localhost", "127.0.0.1", "nyx.local", "192.168."))


def _is_local_auth_error(err_str: str) -> bool:
    err_lower = (err_str or "").lower()
    return (
        "authentication_error" in err_lower
        or "invalid api key" in err_lower
        or "api key required" in err_lower
        or "'code': 401" in err_str
    )


def _restore_all_placeholders(result, deva_registry, iast_registry, struct_registry, mark_skt):
    result = restore_devanagari(result, deva_registry, mark_skt)
    result = restore_iast_lines(result, iast_registry)
    result = restore_br(result)
    result = restore_structure(result, struct_registry)
    return result


def _restore_indexed_lines(raw_result: str, source_lines: list):
    """Restore model output prefixed with [L0], [L1], ... aligned to source_lines."""
    result_lines = raw_result.split('\n')
    restored_lines = [None] * len(source_lines)
    unmatched_lines = []
    for r_line in result_lines:
        m = re.match(r'^\s*\[?[LЛlл]?\s*(\d+)\s*\]?[\s:\.\-]*\s*(.*)$', r_line, re.IGNORECASE)
        if m:
            idx = int(m.group(1))
            content = m.group(2)
            if 0 <= idx < len(source_lines):
                restored_lines[idx] = content
            else:
                unmatched_lines.append(r_line)
        elif r_line.strip():
            unmatched_lines.append(r_line)

    unmatched_idx = 0
    line_dropped = False
    for idx, src_l in enumerate(source_lines):
        if src_l.strip():
            if restored_lines[idx] is None:
                if unmatched_idx < len(unmatched_lines):
                    clean_line = re.sub(
                        r'^\s*\[?[LЛlл]?\s*\d+\s*\]?[\s:\.\-]*\s*',
                        '',
                        unmatched_lines[unmatched_idx],
                        flags=re.IGNORECASE,
                    )
                    restored_lines[idx] = clean_line
                    unmatched_idx += 1
                else:
                    line_dropped = True
                    restored_lines[idx] = src_l
        else:
            restored_lines[idx] = ''

    return '\n'.join(restored_lines), line_dropped


def _validate_chunk_output(
    result_str: str,
    protected: str,
    source_lines: list,
    target_lang: str,
    struct_registry: dict,
    deva_registry: dict,
    line_dropped: bool = False,
    check_nyquist: bool = True,
    check_deva: bool = True,
):
    """Validate structure, line count, Devanāgarī placeholders, language leaks, and optional Nyquist roundtrip."""
    if line_dropped:
        return False, "Line dropped by LLM (missing prefix line restoration)"

    expected_lines = len([l for l in source_lines if l.strip()])
    got_lines = len([l for l in result_str.split('\n') if l.strip()])
    if expected_lines != got_lines:
        return False, f"Line count mismatch (Expected non-empty: {expected_lines}, Got: {got_lines})"

    missing_struct = [k for k in struct_registry if k not in result_str]
    if missing_struct:
        return False, f"Missing structure placeholders: {len(missing_struct)} dropped"

    if check_deva:
        missing_deva = [k for k in deva_registry if k not in result_str]
        if missing_deva:
            return False, f"Dropped {len(missing_deva)} Devanagari placeholder(s)"

    if target_lang != 'de':
        scripts_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        if scripts_dir not in sys.path:
            sys.path.insert(0, scripts_dir)
        try:
            from translation_qa import COMMON_DE_WORDS
            words = set(re.findall(r'\b[a-zäöüß]+\b', result_str.lower()))
            de_hits = words.intersection(COMMON_DE_WORDS)
            src_words = set(re.findall(r'\b[a-zäöüß]+\b', protected.lower()))
            shared_hits = de_hits.intersection(src_words)
            if len(shared_hits) >= 2:
                return False, f"Untranslated German detected ({len(shared_hits)} common marker words found)"
        except Exception:
            pass

    if target_lang not in ('de', 'en'):
        safe_english_words = ['the', 'is', 'to', 'and', 'that', 'of', 'for', 'this', 'are', 'with']
        en_pattern = re.compile(r'\b(' + '|'.join(safe_english_words) + r')\b', re.IGNORECASE)
        en_result_count = len(en_pattern.findall(result_str))
        if en_result_count >= 3:
            en_source_count = len(en_pattern.findall(protected))
            if en_result_count > en_source_count + 2:
                return False, f"English fallback leak detected ({en_result_count} English marker words found)"

    if check_nyquist:
        nyq_passed, nyq_reason = run_nyquist_check(target_lang, protected, result_str)
        if not nyq_passed:
            return False, nyq_reason

    return True, ""


def run_nyquist_check(target_lang, source_text, translated_text):
    if target_lang not in ['cop', 'am', 'zu']:
        return True, ""

    sys.stdout.write(f"[{target_lang}] Running Nyquist Check (Semantic Round-Trip)...\n")
    sys.stdout.flush()

    prompt = (
        f"Translate the following {target_lang} text into English. "
        f"Output ONLY the English translation without any notes or formatting:\n\n{translated_text}"
    )
    data = {
        "model": MODEL,
        "messages": [{"role": "user", "content": prompt}],
        "temperature": 0.1,
        "max_tokens": 8192
    }

    try:
        from .lock import touch_nyx_lock_heartbeat
        touch_nyx_lock_heartbeat()
        headers = {'Content-Type': 'application/json'}
        if config.LOCAL_API_KEY:
            headers['Authorization'] = f'Bearer {config.LOCAL_API_KEY}'
        req = urllib.request.Request(
            API_URL,
            data=json.dumps(data).encode('utf-8'),
            headers=headers,
        )
        if _is_local_url(API_URL):
            opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
            ctx = opener.open(req, timeout=300)
        else:
            ctx = urllib.request.urlopen(req, timeout=300)
        with ctx as response:
            res_data = json.loads(response.read().decode('utf-8'))
            if 'error' in res_data:
                return False, f"Nyquist Check Failed (API Error: {res_data['error']})"
            back_text = res_data['choices'][0]['message']['content']

            def get_keywords(t):
                t = t.replace(":br", " ")
                t = re.sub(r'⟪.*?⟫', ' ', t)
                return set(re.findall(r'\b\w{5,}\b', t.lower()))

            src_words = get_keywords(source_text)
            back_words = get_keywords(back_text)

            if not src_words:
                return True, ""

            intersection = src_words.intersection(back_words)
            ratio = len(intersection) / len(src_words)

            if ratio < 0.15:
                return False, f"Nyquist Test Failed (Semantic Match: {ratio*100:.1f}%)"
            sys.stdout.write(f"[{target_lang}] Nyquist Check Passed (Semantic Match: {ratio*100:.1f}%)\n")
            sys.stdout.flush()
            return True, ""
    except Exception as e:
        return False, f"Nyquist Check Exception: {str(e)}"


def _call_gemini_fallback(system: str, indexed_protected: str, target_lang: str, temperature: float, model: str = None):
    """Stufe 2: Direct Google Gemini API fallback using x-goog-api-key header."""
    if not config.GEMINI_API_KEY:
        return None, "GEMINI_API_KEY not set"

    url = (
        config.GEMINI_API_URL
        if (not model or model == config.GEMINI_MODEL)
        else f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
    )
    payload = {
        "systemInstruction": {"parts": [{"text": system}]},
        "contents": [{"role": "user", "parts": [{"text": indexed_protected}]}],
        "generationConfig": {
            "temperature": temperature,
            "maxOutputTokens": 8192,
            "thinkingConfig": {"thinkingLevel": "low"},
        },
    }
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode('utf-8'),
        headers={
            'Content-Type': 'application/json',
            'x-goog-api-key': config.GEMINI_API_KEY,
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=120) as response:
            res_data = json.loads(response.read().decode('utf-8'))
        candidates = res_data.get('candidates') or []
        if not candidates:
            return None, f"Empty Gemini candidates ({res_data.get('promptFeedback', 'no feedback')})"
        parts = candidates[0].get('content', {}).get('parts') or []
        text = ''.join(
            p.get('text', '') for p in parts if isinstance(p, dict) and not p.get('thought')
        ).strip()
        if not text:
            return None, "Gemini returned empty text"
        return text, ""
    except Exception as e:
        return None, f"Gemini API Error: {e}"


def _call_deepl_fallback(protected: str, target_lang: str):
    """Stufe 3: DeepL API fallback (skipped cleanly if DEEPL_API_KEY unset or language unsupported)."""
    if not config.DEEPL_API_KEY:
        return None, "DEEPL_API_KEY not set"

    deepl_lang_map = {
        "zh-CN": "ZH-HANS",
        "zh": "ZH-HANT",
        "sh": "HR",
        "pt": "PT-PT",
        "en": "EN-US",
    }
    deepl_unsupported = {"rm", "cop", "grc", "akk", "arc", "gez", "am"}
    if target_lang in deepl_unsupported:
        return None, "Unsupported language"

    target_deepl = deepl_lang_map.get(target_lang, target_lang.upper())
    data_deepl = urllib.parse.urlencode({
        "text": protected,
        "target_lang": target_deepl,
        "preserve_formatting": "1",
        "tag_handling": "xml",
    }).encode('utf-8')
    req_deepl = urllib.request.Request(
        config.DEEPL_API_URL,
        data=data_deepl,
        headers={
            'Authorization': f'DeepL-Auth-Key {config.DEEPL_API_KEY}',
            'Content-Type': 'application/x-www-form-urlencoded',
        },
    )
    try:
        with urllib.request.urlopen(req_deepl, timeout=60) as response:
            res_data_deepl = json.loads(response.read().decode('utf-8'))
        translations = res_data_deepl.get('translations') or []
        if not translations:
            return None, "DeepL returned empty translations"
        return translations[0].get('text', ''), ""
    except Exception as e:
        return None, f"DeepL API Error: {e}"


def _call_anthropic_fallback(system: str, indexed_protected: str, target_lang: str):
    """Stufe 4: Anthropic Claude fallback (claude-sonnet-5)."""
    if not config.ANTHROPIC_API_KEY:
        return None, "ANTHROPIC_API_KEY not set"

    system_claude = (
        system
        + "\n\nCRITICAL INSTRUCTION: You are the final fallback tier. "
        "Previous translations failed because they left German words untranslated or dropped placeholders. "
        "You MUST translate literally every single German word to the target language, no exceptions. "
        "If you don't know a word, translate it to English. Never leave German words in the output. "
        "Maintain exact line counts and placeholders."
    )
    data_claude = {
        "model": config.ANTHROPIC_MODEL,
        "max_tokens": 8192,
        "system": system_claude,
        "messages": [{"role": "user", "content": indexed_protected}],
    }
    req_claude = urllib.request.Request(
        config.ANTHROPIC_API_URL,
        data=json.dumps(data_claude).encode('utf-8'),
        headers={
            'x-api-key': config.ANTHROPIC_API_KEY,
            'anthropic-version': '2023-06-01',
            'Content-Type': 'application/json',
        },
    )
    res_data_claude = None
    try:
        with urllib.request.urlopen(req_claude, timeout=120) as response:
            res_data_claude = json.loads(response.read().decode('utf-8'))
        text = ''.join(
            block.get('text', '')
            for block in res_data_claude.get('content', [])
            if isinstance(block, dict) and block.get('type') == 'text'
        ).strip()
        if not text:
            return None, "Claude returned empty text"
        return text, ""
    except Exception as e:
        return None, f"Claude API Error: {e}"


def _run_cloud_fallbacks(
    protected: str,
    indexed_protected: str,
    source_lines: list,
    target_lang: str,
    system: str,
    deva_registry: dict,
    iast_registry: dict,
    struct_registry: dict,
    mark_skt: bool,
    trigger_reason: str,
):
    """Execute Stufe 2 (Gemini Direct) -> Stufe 3 (DeepL) -> Stufe 4 (Claude Sonnet 5)."""
    last_reason = trigger_reason

    # Stufe 2: Gemini Direct API (with fast secondary model failover on 429/404)
    gemini_models = list(getattr(config, "GEMINI_FALLBACK_MODELS", [config.GEMINI_MODEL]))
    gemini_key_missing = False
    for model_id in gemini_models:
        if gemini_key_missing:
            break
        sys.stdout.write(f"[{target_lang}] [Stufe 2] Invoking Gemini Fallback ({model_id})...\n")
        sys.stdout.flush()
        for gem_temp in (0.2, 0.4):
            raw_gem, err = _call_gemini_fallback(system, indexed_protected, target_lang, gem_temp, model=model_id)
            if err:
                sys.stdout.write(f"[{target_lang}] [Stufe 2] {err}\n")
                sys.stdout.flush()
                last_reason = err
                if "not set" in err:
                    gemini_key_missing = True
                    break
                err_lower = err.lower()
                if any(code in err_lower for code in ("429", "404", "503", "timed out")):
                    break
                continue
            gem_str, gem_dropped = _restore_indexed_lines(raw_gem, source_lines)
            ok, qc_reason = _validate_chunk_output(
                gem_str, protected, source_lines, target_lang, struct_registry, deva_registry,
                line_dropped=gem_dropped, check_nyquist=True, check_deva=True,
            )
            if ok:
                sys.stdout.write(f"[{target_lang}] [Stufe 2] Gemini ({model_id}) success!\n")
                sys.stdout.flush()
                return _restore_all_placeholders(gem_str, deva_registry, iast_registry, struct_registry, mark_skt), 1
            last_reason = qc_reason
            sys.stdout.write(f"[{target_lang}] [Stufe 2] Gemini QC failed ({qc_reason}). Retrying...\n")
            sys.stdout.flush()

    # Stufe 3: DeepL API
    sys.stdout.write(f"[{target_lang}] [Stufe 3] Invoking DeepL Fallback API...\n")
    sys.stdout.flush()
    deepl_str, deepl_err = _call_deepl_fallback(protected, target_lang)
    if deepl_err:
        sys.stdout.write(f"[{target_lang}] [Stufe 3] Skipped/failed ({deepl_err}). Escalating to Stufe 4...\n")
        sys.stdout.flush()
        last_reason = deepl_err
    else:
        ok, qc_reason = _validate_chunk_output(
            deepl_str, protected, source_lines, target_lang, struct_registry, deva_registry,
            line_dropped=False, check_nyquist=True, check_deva=True,
        )
        if ok:
            sys.stdout.write(f"[{target_lang}] [Stufe 3] DeepL success!\n")
            sys.stdout.flush()
            return _restore_all_placeholders(deepl_str, deva_registry, iast_registry, struct_registry, mark_skt), 2
        last_reason = qc_reason
        sys.stdout.write(f"[{target_lang}] [Stufe 3] DeepL QC failed ({qc_reason}). Escalating to Stufe 4...\n")
        sys.stdout.flush()

    # Stufe 4: Claude Sonnet 5
    sys.stdout.write(f"[{target_lang}] [Stufe 4] Invoking Claude Fallback ({config.ANTHROPIC_MODEL})...\n")
    sys.stdout.flush()
    raw_claude, claude_err = _call_anthropic_fallback(system, indexed_protected, target_lang)
    if claude_err:
        sys.stdout.write(f"[{target_lang}] [Stufe 4] {claude_err}\n")
        sys.stdout.flush()
        return f"ERROR: Quality Control Failed ({claude_err})", 3

    c_str, c_dropped = _restore_indexed_lines(raw_claude, source_lines)
    ok, qc_reason = _validate_chunk_output(
        c_str, protected, source_lines, target_lang, struct_registry, deva_registry,
        line_dropped=c_dropped, check_nyquist=True, check_deva=True,
    )
    if ok:
        sys.stdout.write(f"[{target_lang}] [Stufe 4] Claude success!\n")
        sys.stdout.flush()
        return _restore_all_placeholders(c_str, deva_registry, iast_registry, struct_registry, mark_skt), 3

    sys.stdout.write(f"[{target_lang}] [Stufe 4] Claude QC failed ({qc_reason}). Final Failure.\n")
    sys.stdout.flush()
    return f"ERROR: Quality Control Failed (Stufe 4) - {qc_reason}", 3

def translate_text(text, target_lang):
    lang_name = LANG_NAMES.get(target_lang, target_lang)
    _mark_skt = (target_lang == 'hi')
    protected, deva_registry = protect_devanagari(text)
    protected, iast_registry = protect_iast_lines(protected)
    protected = protect_br(protected)
    protected, struct_registry = protect_structure(protected)
    heading_mappings = {
        'en': "e.g. '# Lesson N'",
        'tr': "e.g. '# Ders N'",
        'es': "e.g. '# Lección N'",
        'it': "e.g. '# Lezione N'",
        'fr': "e.g. '# Leçon N'",
        'hi': "e.g. '# पाठ N'",
        'ru': "e.g. '# Урок N'",
        'uk': "e.g. '# Урок N'",
        'bg': "e.g. '# Урок N'",
        'ta': "e.g. '# பாடம் N'",
        'pa': "e.g. '# ਪਾਠ N'",
        'la': "e.g. '# Lectio N'",
        'rm': "e.g. '# Lecziun N'",
        'ro': "e.g. '# Lecție N'",
        'he': "e.g. '# שיעור N'",
        'id': "e.g. '# Pelajaran N'",
        'zh-CN': "e.g. '# 第N课'",
        'zh': "e.g. '# 第N課'",
        'ar': "e.g. '# الدرس N'",
        'arc': "e.g. '# ܡܠܦܢܘܬܐ N'",
        'th': "e.g. '# บทที่ N'",
        'el': "e.g. '# Μάθημα N'",
        'grc': "e.g. '# Μάθημα N'",
        'fa': "e.g. '# درس N'",
        'cop': "e.g. '# ⲙⲁⲑⲏⲙⲁ N'",
        'fi': "e.g. '# Oppitunti N'",
        'hu': "e.g. '# Lecke N'",
        'nl': "e.g. '# Les N'",
        'pt': "e.g. '# Lição N'",
        'vi': "e.g. '# Bài N'",
        'zu': "e.g. '# Isifundo N'",
        'af': "e.g. '# Lesing N'",
        'lt': "e.g. '# Pamoka N'",
        'sh': "e.g. '# Lekcija N'",
        'sq': "e.g. '# Mësimi N'",
        'akk': "e.g. '# Limmadum N'",
        'am': "e.g. '# ትምህርት N'",
        'gez': "e.g. '# ትምህርቲ N'",
        'pl': "e.g. '# Lekcja N'",
        'cs': "e.g. '# Lekce N'",
        'sk': "e.g. '# Lekcia N'",
        'sl': "e.g. '# Lekcija N'",
        'ka': "e.g. '# გაკვეთილი N'",
        'hy': "e.g. '# Դաս N'",
        'si': "e.g. '# පාඩම N'",
        'te': "e.g. '# పాఠం N'",
        'da': "e.g. '# Lektion N'",
        'no': "e.g. '# Leksjon N'",
        'sv': "e.g. '# Lektion N'",
        'is': "e.g. '# Kennslustund N'",
    }
    target_example = heading_mappings.get(target_lang, "")
    if target_example:
        target_example = f" ({target_example})"
    system = (
        f"You are a scholarly translator. Translate ALL German text in this Sanskrit-education markdown to {lang_name}. "
        "Rules: "
        "(1) Translate every German word — including captions, image descriptions, verse translations, and prose. "
        "(2) Preserve unchanged: Markdown syntax, IAST transliterations, YAML frontmatter keys, HTML comments, ⟨DEVA_N⟩ placeholders, ⟨IAST_L_N⟩ placeholders, ⟨BR⟩ placeholders, and ⟨STRUCT_N⟩ placeholders. "
        f"(3) Translate '# Lektion N', '## Übung', '### Wortliste', and ALL subheadings (including '## B) Wortformen', '## Verbformen-Übung', '## Wiederholungsübung', etc.) strictly to the target-language equivalent{target_example}. Headings and frontmatter titles must NEVER be translated into English unless the target language is English! "
        "(4) NEVER add TODO comments, fallback markers, or any annotations of your own. Translate ALL text strictly into the target language. Translating into English as a fallback is strictly FORBIDDEN unless the target language is English. "
        "(5) Keep the scholarly editorial tone throughout. "
        "(6) CRITICAL: Preserve the exact line count of the source. Every source line must appear as exactly one output line. NEVER delete, merge, or collapse lines. "
        "(6a) CRITICAL: Each non-empty line of the input is prefixed with a bracketed identifier like [L0], [L1], [L2]... You MUST preserve these identifiers exactly at the start of each translated line. Do not translate, modify, or remove them. "
        "(7) CRITICAL: Copy every ⟨DEVA_N⟩ and ⟨IAST_L_N⟩ placeholder character-for-character. They are replaced with Devanāgarī and IAST text after translation — do NOT interpret, transliterate, or remove them. "
        "(7a) CRITICAL: Lines consisting ONLY of ⟨DEVA_N⟩ tokens (and spaces/punctuation like ।  ॥) are Sanskrit verse lines. Copy every token on that line verbatim. NEVER transliterate Sanskrit verses into the target script — the placeholders will be restored to Devanāgarī automatically. "
        "(7b) CRITICAL: Preserve ALL Markdown image syntax exactly: ![alt](/path/to/image.jpg) — never drop the parentheses around the image path. "
        "(8) Numbered exercise sentences (e.g. '3. Śūdras erlangen...', '4. Die Kṣatriyas...') MUST be translated to the target language even when they begin with Sanskrit proper nouns in IAST notation. The IAST proper noun is preserved as-is; only the surrounding German words are translated."
    )
    source_lines = protected.split('\n')
    indexed_lines = [
        f"[L{idx}] {l}" if l.strip() else l
        for idx, l in enumerate(source_lines)
    ]
    indexed_protected = '\n'.join(indexed_lines)

    max_ph_retries = 2
    last_qc_reason = ""
    for ph_attempt in range(max_ph_retries):
        current_api_url = API_URL
        current_model = MODEL
        local_key = config.LOCAL_API_KEY
        is_local = _is_local_url(current_api_url)

        temps = [0.1, 0.3, 0.5, 0.7]
        penalties = [1.15, 1.20, 1.25, 1.30]
        temperature = temps[min(ph_attempt, len(temps) - 1)]
        repetition_penalty = penalties[min(ph_attempt, len(penalties) - 1)]

        user_prompt = indexed_protected
        if ph_attempt > 0 and last_qc_reason:
            user_prompt = (
                "CRITICAL CORRECTION REQUIRED:\n"
                f"Your previous translation failed Quality Control for this reason: {last_qc_reason}\n\n"
                "You MUST fix this error. If you failed to translate sentences, translate EVERY single word now. "
                "If you dropped lines or placeholders, preserve line count and all ⟨DEVA_N⟩ / ⟨STRUCT_N⟩ tokens strictly. "
                f"Translate the following text:\n\n{indexed_protected}"
            )

        data = {
            "model": current_model,
            "messages": [
                {"role": "system", "content": system},
                {"role": "user", "content": user_prompt}
            ],
            "temperature": temperature,
            "max_tokens": 8192,
            "repetition_penalty": repetition_penalty
        }

        max_retries = 5
        got_response = False
        for attempt in range(max_retries):
            try:
                from .lock import touch_nyx_lock_heartbeat
                touch_nyx_lock_heartbeat()

                start_time = time.time()
                curl_cmd = ['curl', '-s']
                if is_local:
                    curl_cmd.extend(['--noproxy', '*'])
                curl_cmd.extend([
                    '-X', 'POST', current_api_url,
                    '-H', 'Content-Type: application/json',
                ])
                if local_key:
                    curl_cmd.extend(['-H', f"Authorization: Bearer {local_key}"])
                curl_cmd.extend([
                    '-d', json.dumps(data),
                    '--connect-timeout', '15', '--max-time', '900', '--keepalive-time', '15'
                ])

                _proc = subprocess.run(
                    curl_cmd,
                    capture_output=True, text=True, timeout=905
                )
                end_time = time.time()
                if _proc.returncode != 0:
                    raise OSError(f"curl exit {_proc.returncode}: {_proc.stderr[:200]}")
                res_data = json.loads(_proc.stdout)
                if 'error' in res_data:
                    raise RuntimeError(f"API Error: {res_data['error']}")
                raw_result = res_data['choices'][0]['message']['content']
                got_response = True

                result, line_dropped = _restore_indexed_lines(raw_result, source_lines)

                if 'usage' in res_data and 'completion_tokens' in res_data['usage']:
                    comp_tokens = res_data['usage']['completion_tokens']
                    elapsed = end_time - start_time
                    if elapsed > 0:
                        tps = comp_tokens / elapsed
                        ts = time.strftime('%H:%M:%S')
                        sys.stdout.write(f"[{ts}]      [Speed: {tps:.1f} t/s | {comp_tokens} tokens in {elapsed:.1f}s]\n")
                        sys.stdout.flush()

                ok, qc_reason = _validate_chunk_output(
                    result, protected, source_lines, target_lang,
                    struct_registry, deva_registry,
                    line_dropped=line_dropped, check_nyquist=True, check_deva=True,
                )
                if ok:
                    return _restore_all_placeholders(
                        result, deva_registry, iast_registry, struct_registry, _mark_skt
                    ), ph_attempt

                last_qc_reason = qc_reason
                if ph_attempt < max_ph_retries - 1:
                    sys.stdout.write(
                        f"[{target_lang}] QC failed: {qc_reason} — retrying ({ph_attempt + 2}/{max_ph_retries}, T={temperature})...\n"
                    )
                    sys.stdout.flush()
                    break

                sys.stdout.write(
                    f"[{target_lang}] [!] Local QC REJECTED on final attempt {ph_attempt + 1}: {qc_reason}. Escalating to cloud fallbacks...\n"
                )
                sys.stdout.flush()
                return _run_cloud_fallbacks(
                    protected, indexed_protected, source_lines, target_lang, system,
                    deva_registry, iast_registry, struct_registry, _mark_skt, qc_reason,
                )

            except Exception as e:
                err_str = str(e)
                err_lower = err_str.lower()
                wait_time = (2 ** attempt) * 5

                if is_local and _is_local_auth_error(err_str):
                    msg = (
                        f"ERROR: Local LLM authentication failed on {current_api_url} "
                        "(set NYX_API_KEY in .env or ~/.env.local)"
                    )
                    sys.stdout.write(f"\n[FATAL/LOCAL AUTH] {msg}\n")
                    sys.stdout.flush()
                    return msg, ph_attempt

                if is_local and ("exit 28" in err_str or "timeout" in err_lower or "500" in err_str or "exit 7" in err_str or "exit 56" in err_str or "exit 52" in err_str or "refused" in err_lower or "choices" in err_lower):
                    ts = time.strftime('%H:%M:%S')
                    sys.stdout.write(f"\n[{ts}] [{target_lang}] Temporary connection issue ({err_str}). Retrying HTTP request in {wait_time}s...\n")
                    sys.stdout.flush()

                if "prefill_memory_exceeded" in err_lower:
                    last_qc_reason = f"prefill_memory_exceeded: {err_str}"
                    sys.stdout.write(f"\n[!] oMLX Prefill Memory Guard error: {err_str}\nEscalating to cloud fallbacks...\n")
                    sys.stdout.flush()
                    return _run_cloud_fallbacks(
                        protected, indexed_protected, source_lines, target_lang, system,
                        deva_registry, iast_registry, struct_registry, _mark_skt, last_qc_reason,
                    )

                if "API Error" in err_str:
                    if "'code': 404" in err_str or "'code': 400" in err_str:
                        last_qc_reason = err_str
                        sys.stdout.write(f"\n[!] API Error 400/404: {err_str}\nSkipping to next tier...\n")
                        sys.stdout.flush()
                        break
                    if "'code': 402" in err_str or "'code': 401" in err_str:
                        sys.stdout.write(f"\n[FATAL] Unrecoverable Auth/Credit API Error encountered: {err_str}\nAborting translation completely.\n")
                        sys.stdout.flush()
                        sys.exit(1)

                msg = f"[{time.strftime('%H:%M:%S')}] [{target_lang}] Connection failed (attempt {attempt+1}/{max_retries}): {err_str}. Retrying in {wait_time}s...\n"
                sys.stdout.write(msg)
                sys.stdout.flush()
                time.sleep(wait_time)

        if not got_response:
            last_qc_reason = f"Local connection failed after {max_retries} attempts"
            if ph_attempt < max_ph_retries - 1:
                sys.stdout.write(f"[{target_lang}] WARNING: Local API failed. Retrying local attempt {ph_attempt + 2}...\n")
                sys.stdout.flush()
                continue
            sys.stdout.write(f"[{target_lang}] WARNING: Local API unreachable — escalating to cloud fallbacks...\n")
            sys.stdout.flush()
            return _run_cloud_fallbacks(
                protected, indexed_protected, source_lines, target_lang, system,
                deva_registry, iast_registry, struct_registry, _mark_skt, last_qc_reason,
            )

    return _run_cloud_fallbacks(
        protected, indexed_protected, source_lines, target_lang, system,
        deva_registry, iast_registry, struct_registry, _mark_skt, last_qc_reason or "Local retries exhausted",
    )
