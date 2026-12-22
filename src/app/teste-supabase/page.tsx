"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase/client";

export default function TesteSupabase() {
  const [resultado, setResultado] = useState("Testando conexão...");

  useEffect(() => {
    async function testar() {
      const { error } = await supabase.auth.getSession();

      if (error) {
        setResultado("Erro na conexão: " + error.message);
      } else {
        setResultado("Conexão com o Supabase funcionando!");
      }
    }

    testar();
  }, []);

  return (
    <main className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
      <div className="rounded-2xl bg-white p-8 shadow-md">
        <h1 className="text-xl font-bold">Teste do Finderfy</h1>
        <p className="mt-4">{resultado}</p>
      </div>
    </main>
  );
}