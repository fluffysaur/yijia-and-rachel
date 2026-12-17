const notionVersion = "2025-09-03";

export function readNotionConfig() {
  const token = process.env.NOTION_TOKEN;
  const dataSourceId = process.env.NOTION_GUEST_DATA_SOURCE_ID;
  if (!token || !dataSourceId) return null;
  return { token, dataSourceId };
}

// Notion's own order seeds the website's category and manual order at the cutover (issue #90).
export const guestListSorts = [
  { property: "Category", direction: "ascending" },
  { timestamp: "created_time", direction: "ascending" },
];

/** Fetch every live page of the Notion Guest List data source, in category then creation order. */
export async function fetchNotionGuestPages({ token, dataSourceId }, fetchImpl = fetch) {
  const pages = [];
  let cursor;

  do {
    const response = await fetchImpl(`https://api.notion.com/v1/data_sources/${dataSourceId}/query`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Notion-Version": notionVersion,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ page_size: 100, sorts: guestListSorts, ...(cursor ? { start_cursor: cursor } : {}) }),
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok) {
      throw new Error(`Notion API error (${response.status}): ${payload?.message ?? "unknown error"}`);
    }

    pages.push(
      ...(payload?.results ?? []).filter((page) => page.object === "page" && !page.in_trash && !page.archived),
    );
    cursor = payload?.has_more ? payload.next_cursor : undefined;
  } while (cursor);

  return pages;
}

/** Pause used between Notion requests and when Notion asks us to slow down (replaced in tests). */
export const notionTiming = {
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  /** Extra attempts after a 429 (rate limited) response, waiting for Retry-After each time. */
  rateLimitRetries: 3,
};

async function notionRequest({ token }, path, init, fetchImpl) {
  for (let attempt = 0; ; attempt += 1) {
    const response = await fetchImpl(`https://api.notion.com/v1/${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${token}`,
        "Notion-Version": notionVersion,
        "Content-Type": "application/json",
      },
    });
    if (response.status === 429 && attempt < notionTiming.rateLimitRetries) {
      const waitSeconds = Number(response.headers?.get?.("retry-after"));
      await notionTiming.sleep((Number.isFinite(waitSeconds) && waitSeconds > 0 ? waitSeconds : 1) * 1000);
      continue;
    }
    const payload = await response.json().catch(() => null);
    if (!response.ok) {
      throw new Error(`Notion API error (${response.status}): ${payload?.message ?? "unknown error"}`);
    }
    return payload;
  }
}

export function fetchNotionPage(config, pageId, fetchImpl = fetch) {
  return notionRequest(config, `pages/${pageId}`, { method: "GET" }, fetchImpl);
}

export function updateNotionPage(config, pageId, properties, fetchImpl = fetch) {
  return notionRequest(config, `pages/${pageId}`, { method: "PATCH", body: JSON.stringify({ properties }) }, fetchImpl);
}

/** Create a Guest List row. Writing a new Category name creates that select option in Notion. */
export function createNotionPage(config, properties, fetchImpl = fetch) {
  return notionRequest(
    config,
    "pages",
    {
      method: "POST",
      body: JSON.stringify({ parent: { type: "data_source_id", data_source_id: config.dataSourceId }, properties }),
    },
    fetchImpl,
  );
}

/** Move a page to Notion's trash (restorable for 30 days) instead of deleting it. */
export function archiveNotionPage(config, pageId, fetchImpl = fetch) {
  return notionRequest(config, `pages/${pageId}`, { method: "PATCH", body: JSON.stringify({ in_trash: true }) }, fetchImpl);
}

/** Take a page back out of Notion's trash (the reverse of archiveNotionPage). */
export function restoreNotionPage(config, pageId, fetchImpl = fetch) {
  return notionRequest(config, `pages/${pageId}`, { method: "PATCH", body: JSON.stringify({ in_trash: false }) }, fetchImpl);
}

/** Every live page whose Category is `category` (null: no category), with their current Sort. */
export async function fetchNotionCategoryPages(config, category, fetchImpl = fetch) {
  const pages = [];
  let cursor;
  do {
    const payload = await notionRequest(
      config,
      `data_sources/${config.dataSourceId}/query`,
      {
        method: "POST",
        body: JSON.stringify({
          page_size: 100,
          filter: category
            ? { property: "Category", select: { equals: category } }
            : { property: "Category", select: { is_empty: true } },
          ...(cursor ? { start_cursor: cursor } : {}),
        }),
      },
      fetchImpl,
    );
    pages.push(...(payload?.results ?? []).filter((page) => page.object === "page" && !page.in_trash && !page.archived));
    cursor = payload?.has_more ? payload.next_cursor : undefined;
  } while (cursor);
  return pages;
}

export function fetchNotionDataSource(config, fetchImpl = fetch) {
  return notionRequest(config, `data_sources/${config.dataSourceId}`, { method: "GET" }, fetchImpl);
}

export function updateNotionDataSource(config, properties, fetchImpl = fetch) {
  return notionRequest(
    config,
    `data_sources/${config.dataSourceId}`,
    { method: "PATCH", body: JSON.stringify({ properties }) },
    fetchImpl,
  );
}
