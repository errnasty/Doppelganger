// Single source of truth for the upload size cap.
//
// Railway runs the app as an ordinary Node server with no body-size ceiling of
// its own, so the limit is ours: 20MB for every kind of file. The matching
// request limits are in next.config.ts, set slightly higher so this check is
// the one that answers.

export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;

/** Human label for hints/toasts. */
export const MAX_UPLOAD_LABEL = "20MB";
