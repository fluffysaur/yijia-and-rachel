import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

function parseThemeColors(css: string): Record<string, string> {
    const colors: Record<string, string> = {};
    const pattern = /--(color-[a-z-]+):\s*(#[0-9a-fA-F]{6})\s*;/g;
    for (const match of css.matchAll(pattern)) {
        colors[match[1]] = match[2].toLowerCase();
    }
    return colors;
}

function hexToRgb(hex: string): [number, number, number] {
    const clean = hex.replace("#", "");
    return [
        Number.parseInt(clean.slice(0, 2), 16),
        Number.parseInt(clean.slice(2, 4), 16),
        Number.parseInt(clean.slice(4, 6), 16),
    ];
}

function srgbToLinear(channel: number): number {
    const normalized = channel / 255;
    return normalized <= 0.03928
        ? normalized / 12.92
        : ((normalized + 0.055) / 1.055) ** 2.4;
}

function relativeLuminance(hex: string): number {
    const [r, g, b] = hexToRgb(hex).map(srgbToLinear);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(foregroundHex: string, backgroundHex: string): number {
    const l1 = relativeLuminance(foregroundHex);
    const l2 = relativeLuminance(backgroundHex);
    const lighter = Math.max(l1, l2);
    const darker = Math.min(l1, l2);
    return (lighter + 0.05) / (darker + 0.05);
}

function blendOver(foregroundHex: string, alpha: number, backgroundHex: string): string {
    const fg = hexToRgb(foregroundHex);
    const bg = hexToRgb(backgroundHex);
    const channels = fg.map((channel, index) =>
        Math.round(channel * alpha + bg[index] * (1 - alpha)),
    );
    return `#${channels.map((value) => value.toString(16).padStart(2, "0")).join("")}`;
}

const sourceRoot = path.join(process.cwd(), "src");
const themeColors = parseThemeColors(readFileSync(path.join(sourceRoot, "styles.css"), "utf8"));

describe("WCAG AA color contrast tokens", () => {
    const color = (name: string) => {
        const value = themeColors[`color-${name}`];
        expect(value, `--color-${name} is missing from styles.css`).toBeDefined();
        return value;
    };
    const papers = ["ivory", "linen", "blush", "butter", "lilac"];
    const textColors = ["olive", "olive-mid", "ink", "taupe", "apricot", "plum"];

    it.each(textColors)("%s text meets 4.5:1 on white and every paper", (name) => {
        for (const background of ["#ffffff", ...papers.map(color)]) {
            expect(contrastRatio(color(name), background)).toBeGreaterThanOrEqual(4.5);
        }
    });

    it("keeps notice text readable on its tint", () => {
        expect(contrastRatio(color("plum"), color("bloom-blush"))).toBeGreaterThanOrEqual(4.5);
        for (const background of ["#ffffff", ...papers.map(color)]) {
            expect(contrastRatio(color("olive"), blendOver(color("olive"), 0.15, background))).toBeGreaterThanOrEqual(4.5);
        }
    });

    it.each(["olive", "olive-mid", "plum", "apricot"])("ivory and white text meet 4.5:1 on %s fills", (name) => {
        expect(contrastRatio(color("ivory"), color(name))).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio("#ffffff", color(name))).toBeGreaterThanOrEqual(4.5);
    });

    it.each(textColors)("%s text meets 4.5:1 on the darkest pixel of the paper grain over ivory", (name) => {
        const darkestGrain = blendOver("#78623c", 18 / 255, color("ivory"));
        expect(contrastRatio(color(name), darkestGrain)).toBeGreaterThanOrEqual(4.5);
    });
});

describe("retired color names", () => {
    it("no source file uses a sage, rose, gold, peach or cream token", () => {
        const retired =
            /(?:--color|text|bg|border|ring|from|to|via|fill|stroke|accent|outline|divide|decoration|shadow|caret|placeholder)-(?:sage|rose|gold|peach|cream)\b/;
        const offenders = readdirSync(sourceRoot, { recursive: true, encoding: "utf8" })
            .filter((file) => /\.(css|tsx?)$/.test(file) && !file.endsWith("colorContrast.test.ts"))
            .filter((file) => retired.test(readFileSync(path.join(sourceRoot, file), "utf8")));
        expect(offenders).toEqual([]);
    });
});
