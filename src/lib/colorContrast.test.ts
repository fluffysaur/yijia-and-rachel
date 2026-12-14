import { readFileSync } from "node:fs";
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

describe("WCAG AA color contrast tokens", () => {
    const css = readFileSync(path.join(process.cwd(), "src", "styles.css"), "utf8");
    const themeColors = parseThemeColors(css);

    const lightBackgrounds = {
        white: "#ffffff",
        ivory: themeColors["color-ivory"],
        cream: themeColors["color-cream"],
        ivoryAlt: "#faf7f2",
        creamAlt: "#f5efe6",
    };

    it("preserves decorative rose and sage palette colors", () => {
        expect(themeColors["color-rose"]).toBe("#b77b75");
        expect(themeColors["color-sage"]).toBe("#bec9b7");
    });

    it("ensures rose-text meets >= 4.5:1 against light and tinted surfaces", () => {
        const roseText = themeColors["color-rose-text"];
        const roseDecor = themeColors["color-rose"];
        const blushDecor = themeColors["color-blush"];
        expect(roseText).toBeDefined();

        for (const bg of Object.values(lightBackgrounds)) {
            expect(contrastRatio(roseText, bg)).toBeGreaterThanOrEqual(4.5);
            expect(contrastRatio(roseText, blendOver(roseDecor, 0.1, bg))).toBeGreaterThanOrEqual(
                4.5,
            );
            expect(contrastRatio(roseText, blendOver(blushDecor, 0.3, bg))).toBeGreaterThanOrEqual(
                4.5,
            );
        }
    });

    it("ensures sage-text meets >= 4.5:1 for labels on light/tinted surfaces and white text on sage-text", () => {
        const sageText = themeColors["color-sage-text"];
        const sageDecor = themeColors["color-sage"];
        expect(sageText).toBeDefined();

        expect(contrastRatio("#ffffff", sageText)).toBeGreaterThanOrEqual(4.5);

        for (const bg of Object.values(lightBackgrounds)) {
            expect(contrastRatio(sageText, bg)).toBeGreaterThanOrEqual(4.5);
            expect(contrastRatio(sageText, blendOver(sageDecor, 0.1, bg))).toBeGreaterThanOrEqual(
                4.5,
            );
        }
    });

    it("ensures taupe meets >= 4.5:1 against all light surfaces", () => {
        const taupe = themeColors["color-taupe"];
        expect(taupe).toBeDefined();

        for (const bg of Object.values(lightBackgrounds)) {
            expect(contrastRatio(taupe, bg)).toBeGreaterThanOrEqual(4.5);
        }
    });
});
