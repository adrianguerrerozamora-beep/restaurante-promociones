"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@supabase/supabase-js";
import { Store, User, Lock, LogIn, AlertCircle } from "lucide-react";

// Inicializamos Supabase
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const supabase = createClient(supabaseUrl, supabaseKey);

const CREDENCIALES_PRUEBA = [
  { rol: "Admin", correo: "admin@escom.mx", pass: "admin123" },
  { rol: "Cajero", correo: "cajero@escom.mx", pass: "caja123" },
  { rol: "Cliente", correo: "cliente@gmail.com", pass: "cliente123" },
];

export default function LoginPage() {
  const [correo, setCorreo] = useState("");
  const [password, setPassword] = useState("");
  const [errorMensaje, setErrorMensaje] = useState("");
  const [cargando, setCargando] = useState(false);
  const router = useRouter();

  const manejarLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMensaje("");
    setCargando(true);

    // Consultamos la tabla de usuarios en Supabase
    const { data, error } = await supabase
      .from("usuarios_mock")
      .select("*")
      .eq("correo", correo.trim())
      .eq("password", password)
      .single();

    if (error || !data) {
      setErrorMensaje("Credenciales incorrectas. Revisa el correo o la contraseña.");
      setCargando(false);
      return;
    }

    // Guardamos la sesión para que /cliente reconozca el correo automáticamente
    localStorage.setItem(
      "usuario_sesion",
      JSON.stringify({ email: data.correo, rol: data.rol })
    );

    // Redirección basada en el rol del usuario
    if (data.rol === "admin") {
      router.push("/admin");
    } else if (data.rol === "cajero") {
      router.push("/cajero");
    } else if (data.rol === "cliente") {
      router.push("/cliente");
    }
  };

  const autocompletar = (emailPrueba: string, passPrueba: string) => {
    setCorreo(emailPrueba);
    setPassword(passPrueba);
    setErrorMensaje("");
  };

  return (
    <main className="min-h-screen flex items-center justify-center bg-stone-100 p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-xl border border-stone-200 overflow-hidden">
        
        {/* Cabecera del Login */}
        <div className="bg-gradient-to-r from-stone-950 via-stone-900 to-stone-950 px-6 py-8 text-center border-b border-amber-500/20">
          <div className="mx-auto w-14 h-14 bg-amber-500/20 text-amber-400 rounded-full flex items-center justify-center mb-4">
            <Store className="h-7 w-7" />
          </div>
          <h1 className="text-2xl font-bold text-white tracking-tight">Sistema de Restaurante</h1>
          <p className="text-amber-200/80 mt-1 text-sm">Módulo de Promociones y Lealtad</p>
        </div>

        {/* Formulario */}
        <div className="p-6 sm:p-8">
          <h2 className="text-lg font-bold text-stone-900 mb-6 text-center">Iniciar Sesión</h2>
          
          <form onSubmit={manejarLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-stone-600 mb-1.5">
                Correo Electrónico
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <User className="h-4 w-4 text-stone-400" />
                </div>
                <input
                  type="email"
                  required
                  value={correo}
                  onChange={(e) => setCorreo(e.target.value)}
                  className="block w-full pl-10 pr-3 py-2.5 border border-stone-300 rounded-xl focus:border-amber-500 focus:ring-2 focus:ring-amber-500/30 outline-none text-sm text-stone-900 transition bg-white"
                  placeholder="ejemplo@escom.mx"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-stone-600 mb-1.5">
                Contraseña
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <Lock className="h-4 w-4 text-stone-400" />
                </div>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="block w-full pl-10 pr-3 py-2.5 border border-stone-300 rounded-xl focus:border-amber-500 focus:ring-2 focus:ring-amber-500/30 outline-none text-sm text-stone-900 transition bg-white"
                  placeholder="••••••••"
                />
              </div>
            </div>

            {errorMensaje && (
              <div className="flex items-center gap-2 p-3 bg-rose-50 text-rose-700 text-xs font-medium rounded-xl border border-rose-200">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{errorMensaje}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={cargando}
              className="w-full mt-2 flex justify-center items-center gap-2 bg-amber-500 hover:bg-amber-400 text-stone-950 font-bold py-3 px-4 rounded-xl shadow-sm transition active:scale-[0.99] disabled:opacity-70 disabled:cursor-not-allowed"
            >
              {cargando ? (
                "Verificando..."
              ) : (
                <>
                  Entrar al sistema <LogIn className="h-4 w-4" />
                </>
              )}
            </button>
          </form>

          {/* Credenciales de prueba (clic para autocompletar) */}
          <div className="mt-7 pt-5 border-t border-stone-200">
            <p className="text-xs text-stone-400 font-semibold mb-3 uppercase tracking-wider text-center">
              Credenciales de prueba
            </p>
            <div className="grid grid-cols-1 gap-2 text-xs">
              {CREDENCIALES_PRUEBA.map((c) => (
                <button
                  key={c.rol}
                  type="button"
                  onClick={() => autocompletar(c.correo, c.pass)}
                  className="w-full bg-stone-50 hover:bg-amber-50/60 hover:border-amber-400 px-3.5 py-2.5 rounded-xl border border-stone-200 flex justify-between items-center transition"
                >
                  <span className="text-stone-700">
                    <b className="text-stone-900">{c.rol}:</b> {c.correo}
                  </span>
                  <span className="font-mono text-stone-500">{c.pass}</span>
                </button>
              ))}
            </div>
          </div>

        </div>
      </div>
    </main>
  );
}