-- Finds the parts of documents that use a question's words. Must be written as
-- the search writes it (lib/ai/retrieval/library.ts), or it isn't used.
create index document_chunks_words_idx on app.document_chunks using gin (to_tsvector('english', content));
