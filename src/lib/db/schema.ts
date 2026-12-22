import { sql } from "drizzle-orm";
import type { RememberedStory } from "@/lib/today/story-memory";
import type {
  OrganizeProgress,
  OrganizeScope,
  OrganizeSummary,
} from "@/lib/directory/organize-plan";
import {
  bigint,
  boolean,
  date,
  halfvec,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  real,
  smallint,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

const EMBEDDING_DIMS = 1024;

// Embeddings are stored as `halfvec` (IEEE fp16), not `vector` (fp32). Both the
// column and its HNSW index carry the raw vector, so fp16 halves BOTH — on a
// library of any size the embedding index is the single largest object in the
// database. The precision that buys it is not precision we were using: cosine
// ranking over unit-norm vectors is stable to ~1e-3, and fp16 resolves ~1e-4
// at these magnitudes.
//
// `halfvec <=> vector` is NOT a defined operator, so every query vector must be
// cast to this same type — see `embeddingParam()` in src/lib/embeddings.
// Requires pgvector >= 0.7.

export const readStatusEnum = pgEnum("read_status", ["unread", "read", "archived"]);
export const itemKindEnum = pgEnum("item_kind", ["article", "document", "directory_item"]);
export const docKindEnum = pgEnum("doc_kind", ["pdf", "markdown", "text", "epub", "docx", "pptx"]);
export const directoryItemKindEnum = pgEnum("directory_item_kind", [
  "saved_article",
  "uploaded_document",
  "user_note",
]);
// Reading pipeline states for Directory items (Kanban). Distinct from the
// feed `read_status` enum — that's per-article unread/read/archived.
export const directoryReadingStatusEnum = pgEnum("directory_reading_status", [
  "inbox",
  "reading",
  "done",
  "review",
]);

export const profiles = pgTable("profiles", {
  id: uuid("id").primaryKey().notNull(),
  email: text("email"),
  displayName: text("display_name"),
  systemPrompt: text("system_prompt"),
  llmConfig: jsonb("llm_config").$type<{
    provider?: "anthropic" | "openai" | "ollama";
    chatModel?: string;
    embeddingsProvider?: "openai" | "voyage" | "ollama";
    embeddingsModel?: string;
  }>(),
  encryptedApiKeys: text("encrypted_api_keys"),
  isSyncing: boolean("is_syncing").default(false).notNull(),
  syncStartedAt: timestamp("sync_started_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const folders = pgTable(
  "folders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    parentId: uuid("parent_id"),
    position: integer("position").default(0).notNull(),
    isInbox: boolean("is_inbox").default(false).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    userNameUnique: uniqueIndex("folders_user_name_unique").on(t.userId, t.name),
    userIdx: index("folders_user_idx").on(t.userId),
  }),
);

export const feeds = pgTable(
  "feeds",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    folderId: uuid("folder_id").references(() => folders.id, { onDelete: "set null" }),
    url: text("url").notNull(),
    title: text("title").notNull(),
    description: text("description"),
    siteUrl: text("site_url"),
    iconUrl: text("icon_url"),
    lastFetchedAt: timestamp("last_fetched_at", { withTimezone: true }),
    lastError: text("last_error"),
    etag: text("etag"),
    lastModified: text("last_modified"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    userUrlUnique: uniqueIndex("feeds_user_url_unique").on(t.userId, t.url),
    folderIdx: index("feeds_folder_idx").on(t.folderId),
  }),
);

export const articles = pgTable(
  "articles",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    feedId: uuid("feed_id")
      .notNull()
      .references(() => feeds.id, { onDelete: "cascade" }),
    folderId: uuid("folder_id").references(() => folders.id, { onDelete: "set null" }),
    guid: text("guid").notNull(),
    url: text("url").notNull(),
    title: text("title").notNull(),
    author: text("author"),
    excerpt: text("excerpt"),
    fullText: text("full_text"),
    fullTextFetchedAt: timestamp("full_text_fetched_at", { withTimezone: true }),
    publishDate: timestamp("publish_date", { withTimezone: true }),
    readStatus: readStatusEnum("read_status").default("unread").notNull(),
    starred: boolean("starred").default(false).notNull(),
    // "Read later" queue — distinct from `starred` (a favourite). Saved from the
    // Daily Brief or reader; surfaced as a Feeds view.
    readLater: boolean("read_later").default(false).notNull(),
    imageUrl: text("image_url"),
    wordCount: integer("word_count"),
    // ── Trending (derived, written by the trending cron) ────────────────
    // How hot this story is right now: cross-feed corroboration × velocity ×
    // recency, plus external heat and personal relevance. See
    // `src/lib/trending/score.ts`. Zero until the cron has scored it, so every
    // ordering that uses it MUST tie-break on publish_date — that way an
    // unscored database (a fresh install, where no cron
    // runs) degrades cleanly to newest-first instead of to arbitrary order.
    trendScore: real("trend_score").default(0).notNull(),
    /** The story this article is one telling of (`story_clusters.id`). */
    clusterId: uuid("cluster_id"),
    trendScoredAt: timestamp("trend_scored_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    feedGuidUnique: uniqueIndex("articles_feed_guid_unique").on(t.feedId, t.guid),
    userReadStatusIdx: index("articles_user_status_idx").on(t.userId, t.readStatus, t.publishDate),
    // Single-feed and single-folder views filter by feed/folder + read_status and
    // sort by publish_date desc. Without these composites the (user,status,date)
    // index above had to scan/refilter — slow to switch into a busy feed/folder.
    feedStatusPubIdx: index("articles_feed_status_pub_idx").on(
      t.feedId,
      t.readStatus,
      t.publishDate.desc(),
    ),
    folderStatusPubIdx: index("articles_folder_status_pub_idx").on(
      t.folderId,
      t.readStatus,
      t.publishDate.desc(),
    ),
    // …and the same two views under the DEFAULT sort, which is trending, not
    // date (src/lib/feeds/sort.ts). The *_status_pub_idx pair above matches the
    // filter but not that order, so opening a folder with thousands of unread
    // articles sorted the whole matching set to find 100. These carry
    // trend_score, and `id` for a total order — the list pages with OFFSET, and
    // a non-unique sort key skips/repeats rows at page boundaries.
    // See migration 0030 for the NULLS-ordering constraint.
    folderStatusTrendIdx: index("articles_folder_status_trend_idx").on(
      t.folderId,
      t.readStatus,
      t.trendScore.desc(),
      t.publishDate.desc(),
      t.id.desc(),
    ),
    feedStatusTrendIdx: index("articles_feed_status_trend_idx").on(
      t.feedId,
      t.readStatus,
      t.trendScore.desc(),
      t.publishDate.desc(),
      t.id.desc(),
    ),
    // No bare (folder_id) or (publish_date) index here. The first is a leading
    // prefix of folder_status_pub_idx / folder_status_trend_idx above, so it
    // could never be the better plan; the second is table-global, and every
    // query that orders by publish_date also filters on user/feed/folder, which
    // the composites already serve. Both were pure write amplification on a
    // table this app inserts into on every feed sync. See migration 0037.
    // Feeds "All" view: per-user list across every read status. The
    // (user,status,date) index above can't give a cross-status date order.
    userPubIdx: index("articles_user_pub_idx").on(t.userId, t.publishDate.desc(), t.id.desc()),
    // Feeds "Starred" view — tiny partial, exact match for its filter+sort.
    starredIdx: index("articles_user_starred_idx")
      .on(t.userId, t.publishDate.desc())
      .where(sql`${t.starred}`),
    readLaterIdx: index("articles_user_readlater_idx")
      .on(t.userId, t.publishDate.desc())
      .where(sql`${t.readLater}`),
    // Supports the retention purge (delete old read, non-kept articles).
    retentionIdx: index("articles_retention_idx")
      .on(t.readStatus, t.createdAt)
      .where(sql`not ${t.starred} and not ${t.readLater}`),
    // Supports the "changed since" reads.
    userUpdatedIdx: index("articles_user_updated_idx").on(t.userId, t.updatedAt),
    // The Feeds default view (unread, trending-first) and the brief's queue
    // read. publish_date is in the index so the tie-break on unscored rows is
    // served by the same scan.
    userTrendIdx: index("articles_user_trend_idx").on(
      t.userId,
      t.readStatus,
      t.trendScore.desc(),
      t.publishDate.desc(),
    ),
    clusterIdx: index("articles_cluster_idx").on(t.clusterId),
  }),
);

export const documents = pgTable(
  "documents",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    folderId: uuid("folder_id").references(() => folders.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    kind: docKindEnum("kind").notNull(),
    sourceUrl: text("source_url"),
    storagePath: text("storage_path"),
    sizeBytes: bigint("size_bytes", { mode: "number" }),
    pageCount: integer("page_count"),
    fullText: text("full_text"),
    metadata: jsonb("metadata").$type<Record<string, unknown>>(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    userIdx: index("documents_user_idx").on(t.userId),
    folderIdx: index("documents_folder_idx").on(t.folderId),
  }),
);

export const documentChunks = pgTable(
  "document_chunks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    documentId: uuid("document_id")
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    chunkIndex: integer("chunk_index").notNull(),
    content: text("content").notNull(),
    tokenCount: integer("token_count"),
    embedding: halfvec("embedding", { dimensions: EMBEDDING_DIMS }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    docChunkUnique: uniqueIndex("doc_chunk_unique").on(t.documentId, t.chunkIndex),
    embeddingIdx: index("document_chunks_embedding_idx")
      .using("hnsw", t.embedding.op("halfvec_cosine_ops")),
    userIdx: index("document_chunks_user_idx").on(t.userId),
  }),
);

/**
 * One row per article, holding the vector for `title + lead` (chunk 0).
 *
 * There is deliberately NO `content` column. The text that was embedded is
 * `title + "\n\n" + excerpt`, which already lives on `articles` — every reader
 * of this table joins `articles` for the snippet it shows (see rag.ts,
 * search.ts, findRelated), so a copy here was written on every insert and read
 * by nothing.
 */
export const articleEmbeddings = pgTable(
  "article_embeddings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    articleId: uuid("article_id")
      .notNull()
      .references(() => articles.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    chunkIndex: integer("chunk_index").default(0).notNull(),
    embedding: halfvec("embedding", { dimensions: EMBEDDING_DIMS }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    articleChunkUnique: uniqueIndex("article_chunk_unique").on(t.articleId, t.chunkIndex),
    // No HNSW index here, deliberately — see ANN_INDEXED_TABLES in
    // src/lib/embeddings/tables.ts and migration 0038. An HNSW element tuple
    // carries the whole vector, so the index cost about as much as the table it
    // indexed, and it could not use the `user_id` predicate every query here
    // has. With the expiry policy in embeddings/policy.ts keeping this table
    // small, an exact scan is fast enough and strictly more accurate.
    // RAG/related queries filter by user_id, and now that the scan is exact
    // this index is what makes it a per-tenant scan rather than a global one.
    userIdx: index("article_embeddings_user_idx").on(t.userId),
  }),
);

// ── Trending ────────────────────────────────────────────────────────────
// All four tables are DERIVED: everything in them is recomputed by the
// trending cron from articles + public signals, so
// any of them can be truncated without data loss.

/**
 * One real-world story, as told by one or more of a user's feeds. Built by
 * clustering recent articles on their embeddings, so "Reuters, the FT and
 * three blogs all covered this" becomes a single row with source_count = 5 —
 * which is the corroboration signal trending is mostly made of.
 *
 * Per-user, because articles are per-user rows: two users subscribed to
 * different outlets legitimately see different source counts for the same
 * story, and that difference is the point.
 */
export const storyClusters = pgTable(
  "story_clusters",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    /** Best headline among the members — what the brief calls the story. */
    title: text("title").notNull(),
    /** Canonical link: the highest-scoring member's url. */
    url: text("url"),
    /** DISTINCT feeds covering it. The anti-spam core of the score: one outlet
     *  posting five times cannot manufacture corroboration. */
    sourceCount: integer("source_count").default(1).notNull(),
    articleCount: integer("article_count").default(1).notNull(),
    firstSeen: timestamp("first_seen", { withTimezone: true }).defaultNow().notNull(),
    lastSeen: timestamp("last_seen", { withTimezone: true }).defaultNow().notNull(),
    /** Articles/hour against this cluster's own baseline — burst detection. */
    velocity: real("velocity").default(0).notNull(),
    /** External heat (GDELT volume, HN points, Google News rank …), normalized. */
    externalVolume: real("external_volume").default(0).notNull(),
    /** Similarity to the user's own notes, cards and followed desks. */
    personalScore: real("personal_score").default(0).notNull(),
    /** The blended figure. See `src/lib/trending/score.ts`. */
    score: real("score").default(0).notNull(),
    /** Desk id from `src/lib/today/topics.ts`, or "other". */
    topicId: text("topic_id"),
    computedAt: timestamp("computed_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    userScoreIdx: index("story_clusters_user_score_idx").on(t.userId, t.score.desc()),
    userSeenIdx: index("story_clusters_user_seen_idx").on(t.userId, t.lastSeen.desc()),
  }),
);

/**
 * Trending terms harvested from public signals (GDELT, Google News, Google
 * Trends, Hacker News). GLOBAL, not per-user: "what the world is talking about"
 * is the same question for everyone, so one fetch per cron run serves every
 * user instead of N fetches hammering the same free endpoints.
 */
export const trendingTerms = pgTable(
  "trending_terms",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Normalized (lowercased, punctuation-stripped) — see topics.ts. */
    term: text("term").notNull(),
    /** Which signal produced it: gdelt | gnews | trends | hn. */
    source: text("source").notNull(),
    /** 0–1 within its source, so no one signal can dominate the blend. */
    weight: real("weight").default(0).notNull(),
    topicId: text("topic_id"),
    fetchedAt: timestamp("fetched_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    termSourceUnique: uniqueIndex("trending_terms_term_source_unique").on(t.term, t.source),
    fetchedIdx: index("trending_terms_fetched_idx").on(t.fetchedAt.desc()),
  }),
);

/**
 * Big stories from the public signals, kept so the brief can show what the
 * user's own feeds MISSED. Global for the same reason as `trending_terms`.
 * Nothing here is ever mixed into the user's article queue — it only feeds the
 * separate "Top stories you're missing" section.
 */
export const externalStories = pgTable(
  "external_stories",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    url: text("url").notNull(),
    title: text("title").notNull(),
    /** Publication name, where the signal gives one. */
    outlet: text("outlet"),
    source: text("source").notNull(),
    topicId: text("topic_id"),
    /** How big the story is in its source's own units, normalized to 0–1. */
    volume: real("volume").default(0).notNull(),
    /** Distinct outlets the signal saw covering it, when it reports that. */
    sourceCount: integer("source_count").default(1).notNull(),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    fetchedAt: timestamp("fetched_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    urlUnique: uniqueIndex("external_stories_url_unique").on(t.url),
    fetchedIdx: index("external_stories_fetched_idx").on(t.fetchedAt.desc(), t.volume.desc()),
    topicIdx: index("external_stories_topic_idx").on(t.topicId, t.volume.desc()),
  }),
);

/**
 * Per-user cursor for the trending cron. The cron is time-boxed against the
 * host's request ceiling (see `src/lib/trending/run.ts`), so it processes users
 * oldest-run-first and stops when the budget runs out; the next run continues
 * from where it stopped. Exactly the resumption strategy feed sync uses.
 */
export const trendingRuns = pgTable("trending_runs", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => profiles.id, { onDelete: "cascade" }),
  lastRunAt: timestamp("last_run_at", { withTimezone: true }).defaultNow().notNull(),
  clusters: integer("clusters").default(0).notNull(),
  scored: integer("scored").default(0).notNull(),
});

// ── Directory: unified permanent storage ────────────────────────────────
// `folders` continues to be used for *feed* organization. The Directory uses
// its own folder tree so renames/moves on one side don't affect the other.

export const directoryFolders = pgTable(
  "directory_folders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    parentId: uuid("parent_id"),
    position: integer("position").default(0).notNull(),
    isInbox: boolean("is_inbox").default(false).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    userNameUnique: uniqueIndex("directory_folders_user_name_unique").on(t.userId, t.name),
    userIdx: index("directory_folders_user_idx").on(t.userId),
  }),
);

export const directoryItems = pgTable(
  "directory_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    folderId: uuid("folder_id").references(() => directoryFolders.id, { onDelete: "set null" }),
    kind: directoryItemKindEnum("kind").notNull(),
    title: text("title").notNull(),
    content: text("content"),
    sourceUrl: text("source_url"),
    articleId: uuid("article_id").references(() => articles.id, { onDelete: "set null" }),
    documentId: uuid("document_id").references(() => documents.id, { onDelete: "set null" }),
    metadata: jsonb("metadata").$type<Record<string, unknown>>(),
    // Reading pipeline (Kanban) state. Defaults to 'inbox' for every item.
    readingStatus: directoryReadingStatusEnum("reading_status").default("inbox").notNull(),
    // For user_note rows we store the embedding directly here (notes have no
    // separate documents row). For saved_article + uploaded_document this is
    // left null — their embeddings live on article_embeddings / document_chunks.
    embedding: halfvec("embedding", { dimensions: EMBEDDING_DIMS }),
    // NOTE: there is also a generated `preview` column (migration 0031) holding
    // substring(content, 1, 240). It is deliberately NOT declared here. Drizzle
    // would then include it in every `select()` over this table, and any
    // database that has not run 0031 yet would fail those queries outright —
    // which is exactly what happened: the Directory rendered "0 items" and lost
    // its folder names, because one missing column rejected the whole
    // Promise.all behind the page. `src/lib/directory/query.ts` asks for it by
    // raw SQL, and only after checking that it exists.
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    userKindUpdatedIdx: index("directory_items_user_idx").on(t.userId, t.kind, t.updatedAt),
    readingStatusIdx: index("directory_items_reading_status_idx").on(
      t.userId,
      t.readingStatus,
      t.updatedAt,
    ),
    // Default Directory listing (newest-updated first, id tiebreaker) — the
    // (user,kind,updated) index above can't give a cross-kind date order.
    // Also serves "changed since" reads.
    userUpdatedIdx: index("directory_items_user_updated_idx").on(
      t.userId,
      t.updatedAt.desc(),
      t.id.desc(),
    ),
    // Folder view: filter by folder, newest-updated first.
    folderUpdatedIdx: index("directory_items_folder_updated_idx").on(t.folderId, t.updatedAt.desc()),
    // Unsorted (inbox) view — partial, exact match for its filter+sort.
    unsortedUpdatedIdx: index("directory_items_unsorted_updated_idx")
      .on(t.userId, t.updatedAt.desc())
      .where(sql`${t.folderId} is null`),
    folderIdx: index("directory_items_folder_idx").on(t.folderId),
    // Sidebar/content-pane badge counts: `group by folder_id where user_id = ?`.
    // Covering, so it plans as an index-only scan (no heap fetches) instead of
    // walking (user,kind,updated) and touching every row's heap page — rows here
    // are wide (content text + embedding vector), so the heap access dominates.
    userFolderIdx: index("directory_items_user_folder_idx").on(t.userId, t.folderId),
    articleIdx: index("directory_items_article_idx").on(t.articleId),
    documentIdx: index("directory_items_document_idx").on(t.documentId),
    embeddingIdx: index("directory_items_embedding_idx").using(
      "hnsw",
      t.embedding.op("halfvec_cosine_ops"),
    ),
  }),
);

export const directoryLinks = pgTable(
  "directory_links",
  {
    sourceItemId: uuid("source_item_id")
      .notNull()
      .references(() => directoryItems.id, { onDelete: "cascade" }),
    targetItemId: uuid("target_item_id")
      .notNull()
      .references(() => directoryItems.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    pk: primaryKey({ columns: [t.sourceItemId, t.targetItemId] }),
    targetIdx: index("directory_links_target_idx").on(t.targetItemId),
    userIdx: index("directory_links_user_idx").on(t.userId),
  }),
);

export const tags = pgTable(
  "tags",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    color: text("color"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    userSlugUnique: uniqueIndex("tags_user_slug_unique").on(t.userId, t.slug),
  }),
);

export const itemTags = pgTable(
  "item_tags",
  {
    tagId: uuid("tag_id")
      .notNull()
      .references(() => tags.id, { onDelete: "cascade" }),
    itemKind: itemKindEnum("item_kind").notNull(),
    itemId: uuid("item_id").notNull(),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    confidence: integer("confidence"),
    source: text("source").default("user").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    pk: primaryKey({ columns: [t.tagId, t.itemKind, t.itemId] }),
    itemIdx: index("item_tags_item_idx").on(t.itemKind, t.itemId),
    userIdx: index("item_tags_user_idx").on(t.userId),
    // Tag-filter + export workload filters (user_id, item_kind, tag_id) then
    // groups by item_id. This composite serves that query shape directly.
    tagFilterIdx: index("item_tags_user_kind_tag_idx").on(t.userId, t.itemKind, t.tagId, t.itemId),
  }),
);

export const rateLimits = pgTable(
  "rate_limits",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    bucket: text("bucket").notNull(),
    count: integer("count").default(0).notNull(),
    windowStart: timestamp("window_start", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    pk: primaryKey({ columns: [t.userId, t.bucket] }),
  }),
);

// Markdown checkbox tasks extracted from Directory items. Materialized so the
// global / Today view doesn't have to scan every note's content. Re-synced
// whenever the host item is saved: delete the item's rows, re-insert parsed.
export const directoryTasks = pgTable(
  "directory_tasks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    itemId: uuid("item_id")
      .notNull()
      .references(() => directoryItems.id, { onDelete: "cascade" }),
    text: text("text").notNull(),
    done: boolean("done").default(false).notNull(),
    dueDate: timestamp("due_date", { withTimezone: true, mode: "date" }),
    // Locate the source line for safe toggle/rewrite back into the markdown.
    lineIndex: integer("line_index").notNull(),
    rawLine: text("raw_line").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    userIdx: index("directory_tasks_user_idx").on(t.userId, t.done, t.dueDate),
    itemIdx: index("directory_tasks_item_idx").on(t.itemId),
  }),
);

export type Profile = typeof profiles.$inferSelect;
export type Folder = typeof folders.$inferSelect;
export type Feed = typeof feeds.$inferSelect;
export type Article = typeof articles.$inferSelect;
export type Document = typeof documents.$inferSelect;
export type DocumentChunk = typeof documentChunks.$inferSelect;
export type DirectoryFolder = typeof directoryFolders.$inferSelect;
export type DirectoryItem = typeof directoryItems.$inferSelect;
export type DirectoryLink = typeof directoryLinks.$inferSelect;
// Spaced-repetition flashcards. Scheduled by FSRS (stability/difficulty);
// legacy SM-2 columns (ease/intervalDays/repetitions) remain for seeding old
// rows and for stats. Cloud migration 0018 adds the FSRS columns.
export const directoryFlashcards = pgTable(
  "directory_flashcards",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    itemId: uuid("item_id").references(() => directoryItems.id, { onDelete: "set null" }),
    question: text("question").notNull(),
    answer: text("answer").notNull(),
    ease: real("ease").default(2.5).notNull(),
    intervalDays: integer("interval_days").default(0).notNull(),
    repetitions: integer("repetitions").default(0).notNull(),
    // FSRS state — null until the card's first FSRS review.
    stability: real("stability"),
    difficulty: real("difficulty"),
    lapses: integer("lapses").default(0).notNull(),
    lastReviewedAt: timestamp("last_reviewed_at", { withTimezone: true }),
    dueDate: timestamp("due_date", { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    dueIdx: index("directory_flashcards_due_idx").on(t.userId, t.dueDate),
    itemIdx: index("directory_flashcards_item_idx").on(t.itemId),
  }),
);

/** One row per flashcard answer; the card itself only keeps its latest state. */
export const flashcardReviews = pgTable(
  "flashcard_reviews",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    cardId: uuid("card_id").references(() => directoryFlashcards.id, { onDelete: "set null" }),
    itemId: uuid("item_id").references(() => directoryItems.id, { onDelete: "set null" }),
    /** FSRS rating: 1 again, 2 hard, 3 good, 4 easy. */
    rating: smallint("rating").notNull(),
    durationSeconds: integer("duration_seconds"),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    userIdx: index("flashcard_reviews_user_idx").on(t.userId, t.reviewedAt),
    cardIdx: index("flashcard_reviews_card_idx").on(t.cardId),
    itemIdx: index("flashcard_reviews_item_idx").on(t.itemId),
  }),
);

/**
 * Active reading time per article or Directory item per day. No foreign key to
 * the item: read articles are purged after 30 days and the time must survive.
 */
export const readingSessions = pgTable(
  "reading_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    itemKind: text("item_kind").$type<"article" | "directory_item">().notNull(),
    itemId: uuid("item_id").notNull(),
    /** The reader's own calendar day, YYYY-MM-DD. */
    day: date("day", { mode: "string" }).notNull(),
    activeSeconds: integer("active_seconds").notNull(),
    title: text("title").notNull(),
    folderName: text("folder_name"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    dayItemUnique: unique("reading_sessions_user_id_day_item_kind_item_id_key").on(
      t.userId,
      t.day,
      t.itemKind,
      t.itemId,
    ),
  }),
);

// ── Quiz: mixed multiple-choice / open-ended question sets ─────────────
// Generated from one or more Directory items (item_ids — a jsonb array, not a
// join table: there's no need to query "quizzes containing item X", and the
// list is small/immutable after generation). Retaking a quiz creates another
// quiz_attempts row rather than overwriting — that history is the whole point
// of "save history, retake later".
export type QuizQuestion =
  // explanation is optional: quizzes generated before this field existed have
  // no such key in their stored jsonb — never assume it's present.
  | { id: string; type: "mc"; question: string; options: string[]; correctIndex: number; explanation?: string }
  | { id: string; type: "open"; question: string; answer: string };

export type QuizAnswer =
  | { questionId: string; type: "mc"; selectedIndex: number }
  | { questionId: string; type: "open"; selfCorrect: boolean };

export const quizzes = pgTable(
  "quizzes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    itemIds: jsonb("item_ids").$type<string[]>().notNull().default([]),
    questions: jsonb("questions").$type<QuizQuestion[]>().notNull().default([]),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    userUpdatedIdx: index("quizzes_user_updated_idx").on(t.userId, t.updatedAt),
  }),
);

export const quizAttempts = pgTable(
  "quiz_attempts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    quizId: uuid("quiz_id")
      .notNull()
      .references(() => quizzes.id, { onDelete: "cascade" }),
    answers: jsonb("answers").$type<QuizAnswer[]>().notNull().default([]),
    score: integer("score").notNull(),
    total: integer("total").notNull(),
    durationSeconds: integer("duration_seconds"),
    completedAt: timestamp("completed_at", { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    quizIdx: index("quiz_attempts_quiz_idx").on(t.quizId, t.completedAt),
    userUpdatedIdx: index("quiz_attempts_user_updated_idx").on(t.userId, t.updatedAt),
  }),
);

// ── Background AI jobs ─────────────────────────────────────────────────
// Transient bookkeeping for long AI work (curriculum notes, gap research)
// that runs outside the request the user is waiting on: the client creates a
// job (fast), kicks a run route whose response is allowed to sever, and polls
// the job's status — so a severed response can never surface as a false error,
// whatever cuts it. NOT synced (like xp_events): jobs are per-device state, and
// the durable output is the Directory note they produce.
export type AiJobKind = "curriculum" | "gap_research" | "organize";

/** Research/curriculum jobs: write a note about `topic` into `folderId`. */
export type ResearchJobPayload = { topic: string; folderId?: string | null };

/**
 * A Directory sort. Unlike the research jobs this one has nothing to hand back
 * at the end (`result_item_id` is a single note id, and a sort produces neither
 * a note nor one id), so its progress and its result live in the payload — the
 * row the client is already polling. Types imported rather than restated so the
 * two can't drift; `import type` is erased at build, so it costs the bundle
 * nothing and creates no cycle.
 */
export type OrganizeJobPayload = {
  scope: OrganizeScope;
  pruneEmpty?: boolean;
  progress?: OrganizeProgress;
  summary?: OrganizeSummary;
};

export type AiJobPayload = ResearchJobPayload | OrganizeJobPayload;

export const aiJobs = pgTable(
  "ai_jobs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    kind: text("kind").$type<AiJobKind>().notNull(),
    payload: jsonb("payload").$type<AiJobPayload>().notNull(),
    status: text("status").$type<"pending" | "running" | "done" | "error">().default("pending").notNull(),
    resultItemId: uuid("result_item_id"),
    error: text("error"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    userCreatedIdx: index("ai_jobs_user_created_idx").on(t.userId, t.createdAt.desc()),
  }),
);

export type AiJob = typeof aiJobs.$inferSelect;

// Daily Brief cache — the latest generated brief per user (one row, upserted).
// NOT synced (derived/transient, like ai_jobs). See migration 0025.
// The story-memory type is imported rather than restated so the column and the
// code that folds it can't drift; `import type` is erased at build, so this
// costs the bundle nothing and creates no cycle.
export type BriefSourceRef = { n: number; id: string; title: string; url: string; feedTitle: string };
export type BriefUsage = { promptTokens: number; completionTokens: number; totalTokens: number };

export const dailyBriefs = pgTable("daily_briefs", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => profiles.id, { onDelete: "cascade" }),
  fingerprint: text("fingerprint").notNull(),
  promptHash: text("prompt_hash").notNull(),
  content: text("content").notNull(),
  sourceMap: jsonb("source_map").$type<BriefSourceRef[]>().notNull().default([]),
  usage: jsonb("usage").$type<BriefUsage | null>(),
  /** Stories the brief has already covered, so tomorrow's can say what
   *  changed instead of introducing them again. See migration 0032 and
   *  `src/lib/today/story-memory.ts`. */
  storyMemory: jsonb("story_memory").$type<RememberedStory[]>().notNull().default([]),
  generatedAt: timestamp("generated_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

/**
 * Verdicts on the Daily Brief's sections — the only signal that teaches it
 * anything. One row per verdict (see migration 0033); the planner reads them
 * aggregated and decayed in `src/lib/today/brief-feedback.ts`.
 */
export const briefFeedback = pgTable(
  "brief_feedback",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    /** The plan's section key ("lead", "topic:ai", …). */
    sectionKey: text("section_key").notNull(),
    /** Desk the verdict is about; null for the lead, which spans desks. */
    topicId: text("topic_id"),
    verdict: text("verdict").$type<"more" | "less">().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    userCreatedIdx: index("brief_feedback_user_created_idx").on(t.userId, t.createdAt.desc()),
  }),
);

// Ask conversation persistence — durable chat threads + messages (previously
// client-only React state). NOT synced (cloud DB is the web source of truth,
// like ai_jobs / daily_briefs). See migration 0026.
export type AskSourceRef = {
  n: number;
  directoryItemId: string;
  title: string;
  kind: "saved_article" | "uploaded_document" | "user_note";
  similarity: number;
};
export type AskWebSource = { title: string; url: string };
export type AskUsage = { promptTokens: number; completionTokens: number; totalTokens: number };

export const askThreads = pgTable(
  "ask_threads",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    title: text("title").default("New conversation").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    userUpdatedIdx: index("ask_threads_user_updated_idx").on(t.userId, t.updatedAt.desc()),
  }),
);

export const askMessages = pgTable(
  "ask_messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    threadId: uuid("thread_id")
      .notNull()
      .references(() => askThreads.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    role: text("role").$type<"user" | "assistant">().notNull(),
    content: text("content").default("").notNull(),
    sources: jsonb("sources").$type<AskSourceRef[]>().notNull().default([]),
    webSources: jsonb("web_sources").$type<AskWebSource[]>().notNull().default([]),
    usage: jsonb("usage").$type<AskUsage | null>(),
    model: text("model"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    threadIdx: index("ask_messages_thread_idx").on(t.threadId, t.createdAt),
  }),
);

export type AskThread = typeof askThreads.$inferSelect;
export type AskMessage = typeof askMessages.$inferSelect;

// Ask memory — durable user-scoped facts injected into the assistant's prompt.
// NOT synced. See migration 0027.
export const askMemory = pgTable(
  "ask_memory",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    fact: text("fact").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    userIdx: index("ask_memory_user_idx").on(t.userId, t.createdAt.desc()),
  }),
);

export type AskMemory = typeof askMemory.$inferSelect;

export type DailyBrief = typeof dailyBriefs.$inferSelect;

export type Tag = typeof tags.$inferSelect;
export type ItemTag = typeof itemTags.$inferSelect;
export type DirectoryTask = typeof directoryTasks.$inferSelect;
export type DirectoryFlashcard = typeof directoryFlashcards.$inferSelect;
export type Quiz = typeof quizzes.$inferSelect;
export type QuizAttempt = typeof quizAttempts.$inferSelect;

// ── User settings ───────────────────────────────────────────────────────
// One row per user; `settings` is a merged JSONB blob of UI preferences that
// must persist + sync (board WIP limits, board filters, …).
export type UserSettingsData = {
  // Preferred AI model id (a CHAT_MODELS id) applied to EVERY AI call in the
  // app — Ask + background generation (decks, quizzes, flashcards, tagging…).
  // Unset/null = the env-configured provider defaults. Additive jsonb key —
  // no migration needed.
  aiModel?: string | null;
  // #10 Directory board WIP limits, keyed by reading-status column id.
  wipLimits?: Record<string, number>;
  // #1 Auto-summarize an article when it's opened in the reader.
  autoSummarizeOnOpen?: boolean;
  // Flashcard/quiz generation preferences (Settings → Flashcards & Quiz).
  // Unset = the DEFAULT_* constants in src/lib/ai/study-options.ts.
  flashcardDifficulty?: "easy" | "medium" | "hard";
  flashcardCount?: number;
  quizDifficulty?: "easy" | "medium" | "hard";
  quizCount?: number;
  // Watermark for the "What's New" panel: the id of the newest changelog entry
  // this user has acknowledged (see src/data/changelog.ts). Entries with a
  // greater id are shown as unseen. Additive jsonb key — no migration needed.
  lastSeenChangelog?: string;
  // Whether this user finished (or dismissed) the intro tour. Server-side so
  // it holds across devices/browsers; the legacy localStorage flag is
  // backfilled on first load. Additive jsonb key — no migration needed.
  onboardingDone?: boolean;
  // Topics the user said they want to learn (onboarding step / Settings).
  // Trending ranks matching stories higher. Shallow-merge caveat: always send the whole
  // array. Additive jsonb key — no migration needed.
  interests?: string[];
  // How much detail the Daily Brief goes into — see BRIEF_LEVEL_CONFIG in
  // src/lib/today/brief-plan.ts. Unset = "standard". Additive jsonb key.
  briefLevel?: "concise" | "standard" | "deep";
  // Desk ids (src/lib/today/topics.ts) the user follows, in priority order:
  // these lead the brief and get a section first. Shallow-merge caveat: always
  // send the whole array. Additive jsonb key — no migration needed.
  briefTopics?: string[];
  // Desks the user defined themselves ("Singapore", "Semiconductors", …), each
  // with the terms that claim an article for it. Ids are namespaced `custom:`
  // so they can sit alongside built-in desk ids in `briefTopics` and in the
  // brief-feedback rows. Validated on read by normalizeCustomDesks() — the
  // settings write path is a generic shallow merge and cannot police shape.
  // Shallow-merge caveat: always send the whole array. Additive jsonb key.
  customDesks?: { id: string; label: string; desk: string; keywords: string[] }[];
  // Standing instructions applied to every section of the brief — voice,
  // emphasis, what to leave out. Replaces the old whole-brief `systemPrompt`
  // override, which lived in localStorage (so it never followed the reader to
  // another device) and bypassed the sectioned brief entirely. Server-side, so
  // it syncs. Additive jsonb key — no migration needed.
  briefInstructions?: string;
  // Stories the reader asked to keep following (src/lib/today/story-follow.ts).
  // Bounded and self-expiring, so this never becomes a second desk list nobody
  // remembers creating. Shallow-merge caveat: always send the whole array.
  followedStories?: { title: string; followedAt: string; lastSeenAt: string }[];
  // Bullets the reader marked as filed under the wrong desk
  // (src/lib/today/desk-suggest.ts). Two jobs: the rejected desk stops claiming
  // that story, and a run of corrections about the same subject becomes the
  // suggestion to create a desk for it. Shallow-merge caveat: whole array.
  briefMisfiles?: { title: string; deskId: string; at: string }[];
};

export const userSettings = pgTable(
  "user_settings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    settings: jsonb("settings").$type<UserSettingsData>().default({}).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    userUnique: uniqueIndex("user_settings_user_unique").on(t.userId),
  }),
);

export type UserSettings = typeof userSettings.$inferSelect;

export { EMBEDDING_DIMS };
