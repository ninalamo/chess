import { redirect } from "next/navigation";

export default function LegacyNewGameRedirect() {
  redirect("/");
}
