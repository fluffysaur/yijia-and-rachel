export const fallbackSiteUrl = "https://yijia-and-rachel.vercel.app";

/**
 * Absolute site origin for link-preview tags. Vercel sets VERCEL_PROJECT_PRODUCTION_URL
 * (host only) to the production custom domain once there is one.
 */
export function resolveSiteUrl(productionUrl: string | undefined): string {
    const value = productionUrl?.trim();
    if (!value) return fallbackSiteUrl;

    const withProtocol = /^https?:\/\//i.test(value) ? value : `https://${value}`;
    return withProtocol.replace(/\/+$/, "");
}
