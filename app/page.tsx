import { redirect } from "next/navigation";
import { HOME_PATH } from "@/lib/auth/routes";

// A entrada do app é o painel. Quem não está logado é levado ao login pelo proxy.
export default function Home() {
  redirect(HOME_PATH);
}
