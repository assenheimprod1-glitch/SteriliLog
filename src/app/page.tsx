import { redirect } from "next/navigation";
import { identity } from "@/lib/data/read";

export default async function Index() {
  redirect(await identity() ? "/dashboard" : "/login");
}
