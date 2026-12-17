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

async function notionRequest({ token }, path, init, fetchImpl) {
  const response = await fetchImpl(`https://api.notion.com/v1/${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      "Notion-Version": notionVersion,
      "Content-Type": "application/json",
    },
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(`Notion API error (${response.status}): ${payload?.message ?? "unknown error"}`);
  }
  return payload;
}

export function fetchNotionPage(config, pageId, fetchImpl = fetch) {
  return notionRequest(config, `pages/${pageId}`, { method: "GET" }, fetchImpl);
}

export function updateNotionPage(config, pageId, properties, fetchImpl = fetch) {
  return notionRequest(config, `pages/${pageId}`, { method: "PATCH", body: JSON.stringify({ properties }) }, fetchImpl);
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
