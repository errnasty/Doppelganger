import { requireUser } from "@/lib/auth";
import { attempt, BodyProblem, loadUploads, UploadScreen } from "@/modules/body";

export const metadata = { title: "Upload activities" };

export default async function UploadPage() {
  await requireUser();
  const { data, error } = await attempt(loadUploads);
  return data ? <UploadScreen {...data} /> : <BodyProblem message={error} />;
}
