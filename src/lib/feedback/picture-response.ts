import { pictureType } from "./picture";

export function pictureResponse(picture: Buffer | null): Response {
  const type = picture && pictureType(picture);
  if (!type) return new Response("No picture", { status: 404 });
  return new Response(new Uint8Array(picture), {
    headers: { "content-type": type, "x-content-type-options": "nosniff", "cache-control": "private, max-age=3600" },
  });
}
