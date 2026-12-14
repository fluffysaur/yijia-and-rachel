import { describe, expect, it } from "vitest";
import {
    fillInviteSegments,
    parseInviteTemplate,
    toPlainText,
    toTelegramText,
    toWhatsAppText,
} from "./inviteFormat";

const convert = (template: string, values: Record<string, string> = {}) => {
    const segments = fillInviteSegments(parseInviteTemplate(template), values);
    return { wa: toWhatsAppText(segments), tg: toTelegramText(segments), plain: toPlainText(segments) };
};

describe("invite formatter", () => {
    it("keeps WhatsApp markup and converts to Telegram markup", () => {
        const { wa, tg, plain } = convert("*Hello* _there_ `code` and *_both_*");
        expect(wa).toBe("*Hello* _there_ `code` and *_both_*");
        expect(tg).toBe("**Hello** __there__ `code` and **__both__**");
        expect(plain).toBe("Hello there code and both");
    });

    it("leaves unmatched markers and snake_case alone", () => {
        const { wa, tg } = convert("2 * 3 and snake_case_word and *open");
        expect(wa).toBe("2 * 3 and snake_case_word and *open");
        expect(tg).toBe("2 * 3 and snake_case_word and *open");
    });

    it("does not format inside typed URLs or code spans", () => {
        const { tg } = convert("_see_ https://example.test/a_b_c and `*x*` then *y*");
        expect(tg).toBe("__see__ https://example.test/a_b_c and `*x*` then **y**");
    });

    it("keeps values unchanged, including markers, $ patterns and placeholders", () => {
        const values = {
            inviteName: "*Tan* _Family_",
            password: "{password}-$&-$$-a_b_c",
            siteUrl: "https://wedding.test/a_b_",
        };
        const { wa, tg } = convert("Dear *{inviteName}*, {password} at {siteUrl}", values);
        expect(wa).toBe("Dear **Tan* _Family_*, {password}-$&-$$-a_b_c at https://wedding.test/a_b_");
        expect(tg).toBe("Dear ***Tan* _Family_**, {password}-$&-$$-a_b_c at https://wedding.test/a_b_");
    });

    it("does not re-expand placeholders found inside values", () => {
        const { plain } = convert("{a} {b}", { a: "{b}", b: "x" });
        expect(plain).toBe("{b} x");
    });

    it("leaves unknown placeholders as written", () => {
        expect(convert("Hi {nobody}").plain).toBe("Hi {nobody}");
    });

    it("does not turn a code-span password into formatting", () => {
        const { tg } = convert("Password: `{password}`", { password: "ab_cd*" });
        expect(tg).toBe("Password: `ab_cd*`");
    });
});
