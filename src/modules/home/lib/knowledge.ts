import "server-only";
import { getKnowledge } from "@/modules/mind";
import { studyByDay } from "@/modules/home/store";

/** Knowledge from the flashcards and from everything read, in the app or logged on a skill. */
export const knowledgeOf = async (userId: string) => getKnowledge(userId, { logged: await studyByDay(userId) });
