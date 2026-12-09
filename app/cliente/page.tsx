"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@supabase/supabase-js";
import { Clock, Ticket, Trash2, LogOut, AlertTriangle, Award, TicketPercent, User } from "lucide-react";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const supabase = createClient(supabaseUrl, supabaseKey);

type Cupon = {
  id: string;
  codigo: string;
  fecha_emision: string;
  promocion: {
    nombre: string;
    tipo: string;
    valor: number;
    fecha_fin?: string | null;
  };
};

type EstadoFidelidad = {
  puntos: number;
  cupon: { codigo: string; tipo: string; valor: number } | null;
};

const obtenerFechaLocalHoy = () => {
  const ahora = new Date();
  const year = ahora.getFullYear();
  const month = String(ahora.getMonth() + 1).padStart(2, "0");
  const day = String(ahora.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const normalizarFecha = (fecha?: string | null) => (fecha ? fecha.slice(0, 10) : null);

const formatearFecha = (fecha: string) => fecha.split("-").reverse().join("/");

export default function ClientePage() {
  const router = useRouter();
  const [cupones, setCupones] = useState<Cupon[]>([]);
  const [cargando, setCargando] = useState(true);
  const [mensajeAdvertencia, setMensajeAdvertencia] = useState("");
  const [correoCliente, setCorreoCliente] = useState("");
  const [clienteId, setClienteId] = useState<string>("");
  const [puntosMeta, setPuntosMeta] = useState<number>(50);
  const [estadoFidelidad, setEstadoFidelidad] = useState<EstadoFidelidad>({ puntos: 0, cupon: null });
  const [cargandoFidelidad, setCargandoFidelidad] = useState(false);
  const [hoy, setHoy] = useState<string>("");

  const cargarFidelidad = async (id: string) => {
    if (!id.trim()) return;
    setCargandoFidelidad(true);

    try {
      const response = await fetch(`/api/fidelidad?cliente_id=${encodeURIComponent(id.trim())}`);
      const data = await response.json();

      if (response.ok) {
        setEstadoFidelidad({ puntos: data.puntos || 0, cupon: data.cupon || null });
        if (data.puntos_meta) setPuntosMeta(data.puntos_meta);
      }
    } catch (e) {
      console.error("Error al cargar fidelidad:", e);
    }
    setCargandoFidelidad(false);
  };

  const cargarCupones = async (silencioso = false) => {
    if (!silencioso) setCargando(true);
    const { data, error } = await supabase
      .from("cupon")
      .select("id, codigo, fecha_emision, promocion(nombre, tipo, valor, fecha_fin)")
      .order("fecha_emision", { ascending: false });

    if (!error && data) {
      // @ts-ignore
      setCupones(data);
    }
    if (!silencioso) setCargando(false);
  };

  useEffect(() => {
    setHoy(obtenerFechaLocalHoy());

    let correoSesion = "cliente@gmail.com";
    const sesion = localStorage.getItem("usuario_sesion");
    if (sesion) {
      try {
        const usuario = JSON.parse(sesion);
        if (usuario?.email) correoSesion = usuario.email;
      } catch {}
    }

    setClienteId(correoSesion);
    cargarFidelidad(correoSesion);
    cargarCupones();

    const canalCupones = supabase
      .channel("cambios-cupones-cliente")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "cupon" },
        () => {
          cargarCupones(true);
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "promocion" },
        () => {
          cargarCupones(true);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(canalCupones);
    };
  }, []);

  const canjearPuntos = async () => {
    if (estadoFidelidad.puntos < puntosMeta || !clienteId.trim()) return;

    try {
      const { data: config } = await supabase
        .from("configuracion_sistema")
        .select("id_promocion_fidelidad")
        .eq("id", 1)
        .maybeSingle();

      let promoId = config?.id_promocion_fidelidad || null;
      let tipoPromo = "porcentaje";
      let valorPromo = 20;

      if (promoId) {
        const { data: promoElegida } = await supabase
          .from("promocion")
          .select("id, tipo, valor")
          .eq("id", promoId)
          .eq("activa", true)
          .maybeSingle();

        if (promoElegida) {
          promoId = promoElegida.id;
          tipoPromo = promoElegida.tipo;
          valorPromo = promoElegida.valor;
        } else {
          promoId = null;
        }
      }

      if (!promoId) {
        const { data: promo } = await supabase
          .from("promocion")
          .select("id, tipo, valor")
          .eq("nombre", "Canje de Puntos")
          .maybeSingle();

        if (promo) {
          promoId = promo.id;
          tipoPromo = promo.tipo;
          valorPromo = promo.valor;
        } else {
          const { data: newPromo, error: npError } = await supabase
            .from("promocion")
            .insert([{ nombre: "Canje de Puntos", tipo: "porcentaje", valor: 20, activa: true }])
            .select("id")
            .single();
          if (npError) throw npError;
          promoId = newPromo.id;
        }
      }

      const codigo = `CANJEA-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
      const { data: cupon, error: cError } = await supabase
        .from("cupon")
        .insert([{
          codigo,
          id_promocion: promoId,
          limite_usos_por_usuario: 1
        }])
        .select("id")
        .single();

      if (cError) throw cError;

      const puntosRestantes = Math.max(0, estadoFidelidad.puntos - puntosMeta);

      const { error: fError } = await supabase
        .from("puntos_fidelidad")
        .update({ puntos: puntosRestantes, cupon_id: cupon.id })
        .eq("cliente_id", clienteId.trim());

      if (fError) throw fError;

      setEstadoFidelidad({
        puntos: puntosRestantes,
        cupon: { codigo, tipo: tipoPromo, valor: valorPromo },
      });
      cargarCupones(true);
      alert("¡Cupón canjeado con éxito! Ya puedes verlo en tu lista.");
    } catch (err: any) {
      console.error("Error al canjear:", err);
      alert("Hubo un problema al generar el cupón: " + err.message);
    }
  };

  const generarCuponRetraso = async () => {
    setMensajeAdvertencia("");

    const { data: config } = await supabase
      .from("configuracion_sistema")
      .select("id_promocion_retraso")
      .eq("id", 1)
      .maybeSingle();

    let promoActiva: any = null;

    if (config?.id_promocion_retraso) {
      const { data } = await supabase
        .from("promocion")
        .select("id, nombre, tipo, valor")
        .eq("id", config.id_promocion_retraso)
        .eq("activa", true)
        .maybeSingle();
      promoActiva = data;
    }

    if (!promoActiva) {
      const { data } = await supabase
        .from("promocion")
        .select("id, nombre, tipo, valor")
        .eq("activa", true)
        .limit(1)
        .maybeSingle();
      promoActiva = data;
    }

    if (!promoActiva) {
      setMensajeAdvertencia("Aviso: El administrador ha desactivado todas las campañas. No es posible generar compensaciones en este momento.");
      return;
    }

    const codigoUnico = `RETRASO-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;
    const { error } = await supabase.from("cupon").insert([
      {
        codigo: codigoUnico,
        id_promocion: promoActiva.id,
        limite_usos_por_usuario: 1
      }
    ]);

    if (!error) {
      if (correoCliente.trim() !== "") {
        const textoDescuento =
          promoActiva.tipo === "porcentaje"
            ? `${promoActiva.valor}% de descuento`
            : `$${promoActiva.valor} MXN de descuento`;

        await fetch("/api/enviar-cupon", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            correo: correoCliente.trim(),
            codigo: codigoUnico,
            nombrePromo: promoActiva.nombre || "Compensación por Retraso",
            descuento: textoDescuento,
          }),
        });
      }

      cargarCupones(true);
    }
  };

  const eliminarCupon = async (id: string) => {
    const { error } = await supabase.from("cupon").delete().eq("id", id);
    if (!error) cargarCupones(true);
  };

  const progresoPuntos = Math.min(100, (estadoFidelidad.puntos / puntosMeta) * 100);
  const puntosFaltantes = Math.max(0, puntosMeta - estadoFidelidad.puntos);

  return (
    <div className="min-h-screen bg-stone-50 flex flex-col">
      <header className="bg-stone-950 text-white border-b border-stone-800 px-4 sm:px-6 py-4 flex justify-between items-center shadow-sm">
        <div className="flex items-center gap-3 min-w-0">
          <User className="h-6 w-6 shrink-0 text-amber-400" />
          <h1 className="text-lg sm:text-xl font-bold tracking-wide truncate">
            Mi Cuenta <span className="hidden sm:inline text-white/50 text-sm font-normal ml-2">| Vista de Cliente</span>
          </h1>
        </div>
        <button onClick={() => router.push("/")} className="flex items-center gap-2 text-sm text-white/75 hover:text-white transition shrink-0">
          <LogOut className="h-4 w-4" /> <span className="hidden sm:inline">Cerrar Sesión</span>
        </button>
      </header>

      <section className="bg-gradient-to-r from-stone-900 via-stone-800 to-stone-900 text-white px-4 sm:px-6 py-6 shadow-md">
        <div className="max-w-5xl w-full mx-auto">
          <div className="bg-white/5 backdrop-blur-sm rounded-2xl p-5 border border-amber-500/20">
            <div className="flex items-center justify-between flex-wrap gap-4">
              <div className="flex items-center gap-4">
                <div className="h-14 w-14 bg-amber-500/20 text-amber-400 rounded-full flex items-center justify-center">
                  <Award className="h-7 w-7" />
                </div>
                <div>
                  <p className="text-sm text-amber-200/80">Puntos Acumulados</p>
                  <p className="text-2xl font-bold text-white">
                    {estadoFidelidad.puntos} / {puntosMeta} puntos
                  </p>
                </div>
              </div>

              <div className="w-full max-w-md">
                <div className="bg-white/15 h-2.5 rounded-full overflow-hidden">
                  <div
                    className="bg-amber-400 h-full transition-all duration-300"
                    style={{ width: `${progresoPuntos}%` }}
                  />
                </div>
                <p className="text-xs text-amber-200/80 mt-1.5 text-center">
                  {estadoFidelidad.puntos < puntosMeta
                    ? `${puntosFaltantes} puntos para ganar tu próximo cupón`
                    : "¡Cupón listo para canjear!"}
                </p>
              </div>
            </div>

            {estadoFidelidad.puntos >= puntosMeta && (
              <div className="mt-4 flex justify-end">
                <button
                  onClick={canjearPuntos}
                  className="bg-amber-500 hover:bg-amber-400 text-stone-950 font-semibold px-5 py-2.5 rounded-xl transition shadow-md inline-flex items-center gap-2"
                >
                  <TicketPercent className="h-4 w-4" />
                  Canjear {puntosMeta} pts por cupón
                </button>
              </div>
            )}
          </div>
        </div>
      </section>

      <main className="flex-1 max-w-5xl w-full mx-auto p-4 sm:p-6 flex flex-col md:flex-row gap-6 sm:gap-8 mt-2">
        <div className="w-full md:w-1/3 space-y-5">
          <div className="bg-white rounded-2xl shadow-sm border border-stone-200 p-5">
            <h3 className="text-base font-bold text-stone-900 mb-2">Mi Perfil</h3>
            <p className="text-sm font-semibold px-3 py-2 rounded-xl border truncate text-amber-900 bg-amber-50 border-amber-200">
              {clienteId || "Cargando..."}
            </p>
            <p className="text-xs text-stone-500 mt-2">
              Proporciona este correo en caja para acumular puntos en tus compras.
            </p>
          </div>

          <div className="bg-white rounded-2xl shadow-sm border border-stone-200 p-6 sm:p-8 text-center flex flex-col items-center">
            <div className="h-14 w-14 bg-stone-100 text-stone-700 rounded-full flex items-center justify-center mb-4">
              <Clock className="h-7 w-7" />
            </div>
            <h2 className="text-lg font-bold text-stone-900 mb-2">Simular Retraso</h2>
            <p className="text-sm text-stone-500 mb-6">
              Presiona aquí para simular que un repartidor tardó más de 15 minutos.
            </p>

            <div className="w-full mb-4 text-left">
              <label className="block text-xs font-semibold text-stone-600 mb-1">
                Correo para recibir el cupón (opcional)
              </label>
              <input
                type="email"
                value={correoCliente}
                onChange={(e) => setCorreoCliente(e.target.value)}
                placeholder="tu_correo@gmail.com"
                className="w-full border border-stone-300 rounded-xl px-3 py-2 text-sm text-stone-900 focus:ring-2 focus:ring-amber-500 outline-none"
              />
            </div>

            {mensajeAdvertencia && (
              <div className="mb-4 bg-amber-50 text-amber-800 p-3 rounded-lg flex items-start gap-2 text-left text-sm border border-amber-200">
                <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" />
                <span>{mensajeAdvertencia}</span>
              </div>
            )}

            <button
              onClick={generarCuponRetraso}
              className="w-full bg-stone-900 hover:bg-stone-800 text-white font-semibold py-3 rounded-xl transition shadow-sm active:scale-95"
            >
              Generar cupón de disculpa
            </button>
          </div>
        </div>

        <div className="w-full md:w-2/3">
          <div className="bg-white rounded-2xl shadow-sm border border-stone-200 overflow-hidden">
            <div className="p-5 sm:p-6 border-b border-stone-100 bg-stone-50/70 flex items-center gap-2">
              <Ticket className="h-5 w-5 text-amber-600" />
              <h2 className="text-base sm:text-lg font-bold text-stone-800">Mis Cupones Disponibles</h2>
            </div>

            <div className="p-5 sm:p-6 space-y-4">
              {cargando || cargandoFidelidad ? (
                <p className="text-center text-stone-400 animate-pulse py-10">Cargando cupones desde la nube...</p>
              ) : cupones.length === 0 ? (
                <div className="text-center py-10">
                  <p className="text-stone-500 font-medium">No tienes cupones disponibles en este momento.</p>
                </div>
              ) : (
                cupones.map((cupon) => {
                  const fechaFin = normalizarFecha(cupon.promocion?.fecha_fin);
                  const estaVencido = Boolean(hoy && fechaFin && hoy > fechaFin);

                  return (
                    <div
                      key={cupon.id}
                      className={`border rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                        estaVencido
                          ? "border-stone-200 bg-stone-100/80 opacity-75"
                          : "border-stone-200 bg-white shadow-sm"
                      }`}
                    >
                      <div className="flex-1">
                        <div className="flex items-center gap-2 flex-wrap mb-1">
                          <span className={`text-xs font-bold uppercase tracking-wider ${estaVencido ? "text-stone-500" : "text-amber-700"}`}>
                            {cupon.promocion?.nombre || "Cupón de Fidelidad"}
                          </span>
                          {estaVencido && (
                            <span className="text-[11px] font-bold uppercase px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 border border-rose-200">
                              Vencido
                            </span>
                          )}
                        </div>

                        <p className="text-stone-700 text-sm font-medium">
                          {cupon.promocion ? (
                            <>
                              Tienes un beneficio de{" "}
                              <strong className={estaVencido ? "text-stone-600" : "text-amber-700"}>
                                {cupon.promocion.tipo === "porcentaje"
                                  ? `${cupon.promocion.valor}%`
                                  : `$${cupon.promocion.valor} MXN`}
                              </strong>{" "}
                              de descuento.
                            </>
                          ) : (
                            <>
                              ¡Felicidades! Has canjeado tus puntos por un descuento especial.
                            </>
                          )}{" "}
                          {!estaVencido && "Muestra este QR en caja."}
                        </p>

                        {fechaFin && (
                          <p className={`text-xs mt-1.5 font-medium ${estaVencido ? "text-rose-600" : "text-stone-500"}`}>
                            {estaVencido
                              ? `Venció el ${formatearFecha(fechaFin)}`
                              : `Válido hasta: ${formatearFecha(fechaFin)}`}
                          </p>
                        )}

                        <div
                          className={`mt-3 inline-block border-2 border-dashed px-4 py-1.5 rounded-lg font-mono text-base sm:text-lg font-bold tracking-widest ${
                            estaVencido
                              ? "border-stone-300 bg-stone-200/70 text-stone-500 line-through"
                              : "border-amber-300 bg-amber-50/60 text-stone-900"
                          }`}
                        >
                          {cupon.codigo}
                        </div>
                      </div>

                      <div className="flex justify-center shrink-0">
                        {estaVencido ? (
                          <div className="w-[113px] h-[113px] rounded-lg border border-dashed border-stone-300 bg-stone-200/60 flex items-center justify-center text-center p-2">
                            <span className="text-xs font-semibold text-stone-500">Cupón vencido</span>
                          </div>
                        ) : (
                          <img
                            src={`https://quickchart.io/qr?text=${encodeURIComponent(cupon.codigo)}&size=105`}
                            alt={`QR del cupón ${cupon.codigo}`}
                            className="rounded-lg border border-stone-200 bg-white p-1"
                          />
                        )}
                      </div>

                      <div className="flex flex-col gap-2 shrink-0">
                        <button onClick={() => eliminarCupon(cupon.id)} className="flex items-center justify-center gap-2 text-rose-600 bg-rose-50 hover:bg-rose-100 text-sm font-semibold px-4 py-2.5 rounded-lg transition">
                          <Trash2 className="h-4 w-4" /> Eliminar
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}