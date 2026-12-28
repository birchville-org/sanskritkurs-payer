(function (root, factory) {
    const api = factory();
    root.QaSubmitHelpers = api;
    if (typeof module === 'object' && module.exports) {
        module.exports = api;
    }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    const utf8Encoder = new TextEncoder();

    /**
     * Encode UTF-8 text to Base64 in fixed-size byte chunks (avoiding call-stack limits).
     */
    function encodeBase64Utf8(text, wrapWidth = 76) {
        const bytes = utf8Encoder.encode(String(text ?? ''));
        if (bytes.length === 0) return '';

        const CHUNK_SIZE = 0x8000;
        const parts = [];
        for (let i = 0; i < bytes.length; i += CHUNK_SIZE) {
            parts.push(String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK_SIZE)));
        }
        const b64 = btoa(parts.join(''));
        if (!wrapWidth || wrapWidth <= 0) return b64;

        const lines = [];
        for (let i = 0; i < b64.length; i += wrapWidth) {
            lines.push(b64.slice(i, i + wrapWidth));
        }
        return lines.join('\r\n');
    }

    /**
     * Sanitize and RFC 2047-encode MIME header values so non-ASCII subjects remain valid
     * and CR/LF header injection is stripped.
     */
    function encodeMimeHeaderValue(text) {
        const cleaned = String(text ?? '').replace(/[\r\n]+/g, ' ').trim();
        if (/^[\x20-\x7E]*$/.test(cleaned)) {
            return cleaned;
        }

        // Max 45 UTF-8 bytes => 60 Base64 chars => 72 total chars per "=?UTF-8?B?...?=" word (<= 75).
        const MAX_WORD_BYTES = 45;
        const words = [];
        let currentChars = [];
        let currentByteLen = 0;

        for (const cp of cleaned) {
            const cpByteLen = utf8Encoder.encode(cp).length;
            if (currentByteLen > 0 && currentByteLen + cpByteLen > MAX_WORD_BYTES) {
                words.push('=?UTF-8?B?' + encodeBase64Utf8(currentChars.join(''), 0) + '?=');
                currentChars = [];
                currentByteLen = 0;
            }
            currentChars.push(cp);
            currentByteLen += cpByteLen;
        }
        if (currentChars.length > 0) {
            words.push('=?UTF-8?B?' + encodeBase64Utf8(currentChars.join(''), 0) + '?=');
        }
        return words.join('\r\n ');
    }

    /**
     * Sanitize attachment filenames to ASCII-safe single-segment names.
     */
    function sanitizeFilename(name) {
        const cleaned = String(name ?? '')
            .replace(/[\r\n\x00-\x1F\x7F"\/\\]/g, '')
            .replace(/[^A-Za-z0-9._-]/g, '_')
            .replace(/^\.+/, '');
        if (!cleaned || cleaned === '.' || cleaned === '..') {
            return 'lesson.md';
        }
        return cleaned;
    }

    function splitNormalizedLines(text) {
        if (text === '') {
            return { lines: [], keys: [], hasTrailingNewline: false };
        }
        const hasTrailingNewline = text.endsWith('\n');
        const body = hasTrailingNewline ? text.slice(0, -1) : text;
        const lines = body.split('\n');
        // Include trailing '\n' in keys so the last line never matches across differing EOF newlines.
        const keys = lines.map((line, idx) =>
            (hasTrailingNewline || idx < lines.length - 1) ? (line + '\n') : line
        );
        return {
            lines,
            keys,
            hasTrailingNewline
        };
    }

    /**
     * Compute a zero-dependency Unified Diff between two strings.
     */
    function buildUnifiedDiff(beforeText, afterText, filePath = 'lesson.md', options = {}) {
        const contextLines = Number.isInteger(options.contextLines) && options.contextLines >= 0
            ? options.contextLines
            : 2;
        const maxMatrixCells = typeof options.maxMatrixCells === 'number' && options.maxMatrixCells > 0
            ? options.maxMatrixCells
            : 4_000_000;

        const beforeNorm = String(beforeText ?? '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
        const afterNorm = String(afterText ?? '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');

        if (beforeNorm === afterNorm) {
            return { changed: false, additions: 0, deletions: 0, hunks: 0, diffText: '' };
        }

        const cleanPath = String(filePath ?? 'lesson.md').replace(/[\r\n]+/g, ' ').replace(/^\/+/, '').trim() || 'lesson.md';
        const a = splitNormalizedLines(beforeNorm);
        const b = splitNormalizedLines(afterNorm);

        let prefixLen = 0;
        while (
            prefixLen < a.keys.length &&
            prefixLen < b.keys.length &&
            a.keys[prefixLen] === b.keys[prefixLen]
        ) {
            prefixLen++;
        }

        let suffixLen = 0;
        while (
            suffixLen < (a.keys.length - prefixLen) &&
            suffixLen < (b.keys.length - prefixLen) &&
            a.keys[a.keys.length - 1 - suffixLen] === b.keys[b.keys.length - 1 - suffixLen]
        ) {
            suffixLen++;
        }

        const midA = a.lines.length - prefixLen - suffixLen;
        const midB = b.lines.length - prefixLen - suffixLen;

        const ops = [];
        for (let i = 0; i < prefixLen; i++) {
            ops.push({ type: ' ', text: a.lines[i], oldIdx: i, newIdx: i });
        }

        if (midA * midB <= maxMatrixCells) {
            const cols = midB + 1;
            const dp = new Int32Array((midA + 1) * cols);
            for (let i = midA - 1; i >= 0; i--) {
                const aKey = a.keys[prefixLen + i];
                const rowOffset = i * cols;
                const nextRowOffset = (i + 1) * cols;
                for (let j = midB - 1; j >= 0; j--) {
                    if (aKey === b.keys[prefixLen + j]) {
                        dp[rowOffset + j] = dp[nextRowOffset + j + 1] + 1;
                    } else {
                        const down = dp[nextRowOffset + j];
                        const right = dp[rowOffset + j + 1];
                        dp[rowOffset + j] = down >= right ? down : right;
                    }
                }
            }

            let i = 0;
            let j = 0;
            while (i < midA && j < midB) {
                if (a.keys[prefixLen + i] === b.keys[prefixLen + j]) {
                    ops.push({
                        type: ' ',
                        text: a.lines[prefixLen + i],
                        oldIdx: prefixLen + i,
                        newIdx: prefixLen + j
                    });
                    i++;
                    j++;
                } else if (dp[(i + 1) * cols + j] >= dp[i * cols + j + 1]) {
                    ops.push({
                        type: '-',
                        text: a.lines[prefixLen + i],
                        oldIdx: prefixLen + i
                    });
                    i++;
                } else {
                    ops.push({
                        type: '+',
                        text: b.lines[prefixLen + j],
                        newIdx: prefixLen + j
                    });
                    j++;
                }
            }
            while (i < midA) {
                ops.push({ type: '-', text: a.lines[prefixLen + i], oldIdx: prefixLen + i });
                i++;
            }
            while (j < midB) {
                ops.push({ type: '+', text: b.lines[prefixLen + j], newIdx: prefixLen + j });
                j++;
            }
        } else {
            // Guard for huge rewrites: avoid quadratic DP allocation.
            for (let i = 0; i < midA; i++) {
                ops.push({ type: '-', text: a.lines[prefixLen + i], oldIdx: prefixLen + i });
            }
            for (let j = 0; j < midB; j++) {
                ops.push({ type: '+', text: b.lines[prefixLen + j], newIdx: prefixLen + j });
            }
        }

        const suffixStartA = a.lines.length - suffixLen;
        const suffixStartB = b.lines.length - suffixLen;
        for (let k = 0; k < suffixLen; k++) {
            ops.push({
                type: ' ',
                text: a.lines[suffixStartA + k],
                oldIdx: suffixStartA + k,
                newIdx: suffixStartB + k
            });
        }

        // Mark missing trailing newline on final old/new line when applicable.
        if (!a.hasTrailingNewline && a.lines.length > 0) {
            for (let idx = ops.length - 1; idx >= 0; idx--) {
                if (ops[idx].type !== '+' && ops[idx].oldIdx === a.lines.length - 1) {
                    ops[idx].noNewline = true;
                    break;
                }
            }
        }
        if (!b.hasTrailingNewline && b.lines.length > 0) {
            for (let idx = ops.length - 1; idx >= 0; idx--) {
                if (ops[idx].type !== '-' && ops[idx].newIdx === b.lines.length - 1) {
                    ops[idx].noNewline = true;
                    break;
                }
            }
        }

        // Precompute cumulative line positions before each op for exact 1-based hunk headers.
        const oldPos = new Array(ops.length + 1);
        const newPos = new Array(ops.length + 1);
        let cOld = 0;
        let cNew = 0;
        for (let k = 0; k < ops.length; k++) {
            oldPos[k] = cOld;
            newPos[k] = cNew;
            if (ops[k].type !== '+') cOld++;
            if (ops[k].type !== '-') cNew++;
        }
        oldPos[ops.length] = cOld;
        newPos[ops.length] = cNew;

        const changeWindows = [];
        for (let k = 0; k < ops.length; k++) {
            if (ops[k].type === ' ') continue;
            const start = Math.max(0, k - contextLines);
            const end = Math.min(ops.length - 1, k + contextLines);
            if (changeWindows.length > 0 && start <= changeWindows[changeWindows.length - 1][1] + 1) {
                changeWindows[changeWindows.length - 1][1] = end;
            } else {
                changeWindows.push([start, end]);
            }
        }

        const output = [`--- a/${cleanPath}`, `+++ b/${cleanPath}`];
        let additions = 0;
        let deletions = 0;

        for (const [start, end] of changeWindows) {
            let oldCount = 0;
            let newCount = 0;
            for (let k = start; k <= end; k++) {
                if (ops[k].type !== '+') oldCount++;
                if (ops[k].type !== '-') newCount++;
            }
            const oldStart = oldCount === 0 ? oldPos[start] : oldPos[start] + 1;
            const newStart = newCount === 0 ? newPos[start] : newPos[start] + 1;
            output.push(`@@ -${oldStart},${oldCount} +${newStart},${newCount} @@`);

            for (let k = start; k <= end; k++) {
                const op = ops[k];
                if (op.type === '+') additions++;
                if (op.type === '-') deletions++;
                output.push(op.type + op.text);
                if (op.noNewline) {
                    output.push('\\ No newline at end of file');
                }
            }
        }

        return {
            changed: true,
            additions,
            deletions,
            hunks: changeWindows.length,
            diffText: output.join('\n')
        };
    }

    function sliceAtBoundary(str, maxChars) {
        if (maxChars <= 0) return '';
        if (str.length <= maxChars) return str;
        let end = maxChars;
        // Avoid splitting a UTF-16 surrogate pair in half.
        const prevCode = str.charCodeAt(end - 1);
        if (prevCode >= 0xD800 && prevCode <= 0xDBFF) {
            end -= 1;
        }
        const lastNewline = str.lastIndexOf('\n', end);
        if (lastNewline >= Math.floor(end * 0.4)) {
            end = lastNewline;
        }
        return str.slice(0, end);
    }

    /**
     * Build plain-text email body containing a change summary and Unified Diff.
     */
    function buildEmailBodyWithDiff({ repoPath, downloadName, diffResult, maxDiffChars = 0 }) {
        const lines = [
            'Hello Webmaster,',
            '',
            `Please find attached my revised version of "${repoPath}" (${downloadName}) from the QA Viewer.`
        ];

        let truncated = false;
        if (!diffResult || !diffResult.changed) {
            lines.push('', 'Summary: No text changes detected compared to the loaded source.');
        } else {
            const hunkWord = diffResult.hunks === 1 ? 'hunk' : 'hunks';
            lines.push(
                '',
                `Summary: +${diffResult.additions} / -${diffResult.deletions} lines (${diffResult.hunks} ${hunkWord})`,
                '',
                '--- Changes (Unified Diff) ---'
            );

            if (maxDiffChars === -1) {
                truncated = true;
                lines.push(
                    '... [Diff omitted for mailto: URL length limit. Open the .eml mail draft or click "Copy Diff" in the QA Viewer for the complete diff.]'
                );
            } else if (maxDiffChars > 0 && diffResult.diffText.length > maxDiffChars) {
                truncated = true;
                lines.push(sliceAtBoundary(diffResult.diffText, maxDiffChars));
                lines.push(
                    '... [Diff truncated for mailto: URL length limit. Open the .eml mail draft or click "Copy Diff" in the QA Viewer for the complete diff.]'
                );
            } else {
                lines.push(diffResult.diffText);
            }
        }

        lines.push('', 'Best regards,', '');
        return {
            bodyText: lines.join('\n'),
            truncated
        };
    }

    /**
     * Build a mailto: URL whose total length stays safely below desktop mail client caps.
     */
    function buildMailtoUrl({ to, repoPath, downloadName, diffResult, maxUrlLength = 1900 }) {
        const recipient = String(to ?? '').replace(/[\r\n]+/g, '').trim();
        const subjectPlain = `QA Correction: ${repoPath}`;
        const prefix = `mailto:${encodeURIComponent(recipient).replace(/%40/g, '@')}?subject=${encodeURIComponent(subjectPlain)}&body=`;

        const full = buildEmailBodyWithDiff({ repoPath, downloadName, diffResult, maxDiffChars: 0 });
        const fullUrl = prefix + encodeURIComponent(full.bodyText);
        if (!diffResult || !diffResult.changed || fullUrl.length <= maxUrlLength) {
            return {
                url: fullUrl,
                truncated: false,
                bodyText: full.bodyText,
                subject: subjectPlain
            };
        }

        // Binary-search largest raw diff slice whose encoded mailto: URL fits maxUrlLength.
        let low = 1;
        let high = diffResult.diffText.length;
        let best = null;

        while (low <= high) {
            const mid = Math.floor((low + high) / 2);
            const candidate = buildEmailBodyWithDiff({ repoPath, downloadName, diffResult, maxDiffChars: mid });
            const candidateUrl = prefix + encodeURIComponent(candidate.bodyText);
            if (candidateUrl.length <= maxUrlLength) {
                best = { url: candidateUrl, bodyText: candidate.bodyText };
                low = mid + 1;
            } else {
                high = mid - 1;
            }
        }

        if (best) {
            return {
                url: best.url,
                truncated: true,
                bodyText: best.bodyText,
                subject: subjectPlain
            };
        }

        const omitted = buildEmailBodyWithDiff({ repoPath, downloadName, diffResult, maxDiffChars: -1 });
        return {
            url: prefix + encodeURIComponent(omitted.bodyText),
            truncated: true,
            bodyText: omitted.bodyText,
            subject: subjectPlain
        };
    }

    /**
     * Build an RFC 5322 + RFC 2045 multipart/mixed .eml draft with editable draft headers,
     * UTF-8 diff body, and the Markdown file attached.
     */
    function buildEmlDraft({
        to,
        subject,
        bodyText,
        attachmentFilename,
        attachmentContent,
        date = new Date(),
        boundary
    }) {
        const safeBoundary = String(
            boundary || ('----PayerQABoundary' + Date.now().toString(16) + Math.random().toString(16).slice(2, 10))
        ).replace(/[\r\n"]/g, '');
        const safeTo = String(to ?? '').replace(/[\r\n]+/g, ' ').trim();
        const safeSubject = encodeMimeHeaderValue(subject);
        const safeFilename = sanitizeFilename(attachmentFilename);
        const safeDate = (date instanceof Date ? date : new Date(date)).toUTCString();

        const lines = [
            'MIME-Version: 1.0',
            `Date: ${safeDate}`,
            `To: ${safeTo}`,
            `Subject: ${safeSubject}`,
            'X-Unsent: 1',
            'X-Uniform-Type-Identifier: com.apple.mail-draft',
            `Content-Type: multipart/mixed; boundary="${safeBoundary}"`,
            '',
            `--${safeBoundary}`,
            'Content-Type: text/plain; charset="UTF-8"',
            'Content-Disposition: inline',
            'Content-Transfer-Encoding: base64',
            '',
            encodeBase64Utf8(bodyText, 76),
            `--${safeBoundary}`,
            `Content-Type: text/markdown; charset="UTF-8"; name="${safeFilename}"`,
            `Content-Disposition: attachment; filename="${safeFilename}"`,
            'Content-Transfer-Encoding: base64',
            '',
            encodeBase64Utf8(attachmentContent, 76),
            `--${safeBoundary}--`,
            ''
        ];

        return lines.join('\r\n');
    }

    return {
        encodeBase64Utf8,
        encodeMimeHeaderValue,
        sanitizeFilename,
        buildUnifiedDiff,
        buildEmailBodyWithDiff,
        buildMailtoUrl,
        buildEmlDraft
    };
});
