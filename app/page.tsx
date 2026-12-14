import { redirect } from "next/navigation";

// A entrada do app é o painel. Na Fase 4, quem não estiver logado será levado ao login.
export default function Home() {
  redirect("/painel");
}
