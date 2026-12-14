export type InviteSegment = {
    text: string;
    bold: boolean;
    italic: boolean;
    code: boolean;
};

type Style = Pick<InviteSegment, "bold" | "italic">;

const urlPattern = /https?:\/\/\S+/y;
const placeholderPattern = /\{\w+\}/y;
const wordChar = /[\p{L}\p{N}]/u;

function matchAt(pattern: RegExp, text: string, index: number) {
    pattern.lastIndex = index;
    return pattern.exec(text)?.[0] ?? null;
}

/** Length of an atom (URL, placeholder, code span) starting at index, or 0. */
function skipAtom(text: string, index: number) {
    const atom = matchAt(urlPattern, text, index) ?? matchAt(placeholderPattern, text, index);
    if (atom) return atom.length;
    if (text[index] === "`") {
        const end = text.indexOf("`", index + 1);
        const newline = text.indexOf("\n", index + 1);
        if (end > index + 1 && (newline === -1 || end < newline)) return end - index + 1;
    }
    return 0;
}

function canOpen(text: string, index: number) {
    const before = text[index - 1];
    const after = text[index + 1];
    return (before === undefined || !wordChar.test(before)) && after !== undefined && !/\s/.test(after) && after !== text[index];
}

function canClose(text: string, index: number) {
    const before = text[index - 1];
    const after = text[index + 1];
    return before !== undefined && !/\s/.test(before) && before !== text[index] && (after === undefined || !wordChar.test(after));
}

function findClose(text: string, marker: string, from: number) {
    for (let i = from; i < text.length; ) {
        if (text[i] === "\n") return -1;
        const atom = skipAtom(text, i);
        if (atom) {
            i += atom;
            continue;
        }
        if (text[i] === marker && i > from && canClose(text, i)) return i;
        i += 1;
    }
    return -1;
}

function parseInto(text: string, style: Style, out: InviteSegment[]) {
    let plain = "";
    const flush = () => {
        if (plain) out.push({ text: plain, ...style, code: false });
        plain = "";
    };

    for (let i = 0; i < text.length; ) {
        const atom = skipAtom(text, i);
        if (atom) {
            if (text[i] === "`") {
                flush();
                out.push({ text: text.slice(i + 1, i + atom - 1), ...style, code: true });
            } else {
                plain += text.slice(i, i + atom);
            }
            i += atom;
            continue;
        }

        const char = text[i];
        if ((char === "*" || char === "_") && canOpen(text, i)) {
            const close = findClose(text, char, i + 1);
            if (close !== -1) {
                flush();
                parseInto(
                    text.slice(i + 1, close),
                    char === "*" ? { ...style, bold: true } : { ...style, italic: true },
                    out,
                );
                i = close + 1;
                continue;
            }
        }
        plain += char;
        i += 1;
    }
    flush();
}

/** Parse WhatsApp-style markup (`*bold*`, `_italic_`, backtick code) once into styled segments. */
export function parseInviteTemplate(template: string): InviteSegment[] {
    const raw: InviteSegment[] = [];
    parseInto(template, { bold: false, italic: false }, raw);

    return raw.reduce<InviteSegment[]>((merged, segment) => {
        const last = merged[merged.length - 1];
        if (last && !segment.code && !last.code && last.bold === segment.bold && last.italic === segment.italic) {
            last.text += segment.text;
        } else {
            merged.push({ ...segment });
        }
        return merged;
    }, []);
}

/** Fill {placeholders} in one pass; unknown placeholders and filled values are never re-scanned. */
export function fillInviteSegments(segments: InviteSegment[], values: Record<string, string>): InviteSegment[] {
    return segments.map((segment) => ({
        ...segment,
        text: segment.text.replace(/\{(\w+)\}/g, (whole, key: string) =>
            Object.hasOwn(values, key) ? values[key] : whole,
        ),
    }));
}

function render(segments: InviteSegment[], bold: string, italic: string) {
    return segments
        .map(({ text, bold: isBold, italic: isItalic, code }) => {
            if (code) return `\`${text}\``;
            let out = text;
            if (isItalic) out = `${italic}${out}${italic}`;
            if (isBold) out = `${bold}${out}${bold}`;
            return out;
        })
        .join("");
}

export function toWhatsAppText(segments: InviteSegment[]) {
    return render(segments, "*", "_");
}

export function toTelegramText(segments: InviteSegment[]) {
    return render(segments, "**", "__");
}

/** The message without any markup characters. */
export function toPlainText(segments: InviteSegment[]) {
    return segments.map((segment) => segment.text).join("");
}
