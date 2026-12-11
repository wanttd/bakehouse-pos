import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/session";
import { getActiveShift } from "@/lib/access";

export default async function HomePage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (user.role === "SUPER_ADMIN") redirect("/dashboard");
  const shift = await getActiveShift(user.id);
  redirect(shift ? "/pos" : "/select-branch");
}
