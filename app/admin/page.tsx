"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@supabase/supabase-js";
import {
  BadgeDollarSign,
  CalendarDays,
  CircleCheck,
  CircleX,
  Percent,
  Plus,
  Ticket,
  Pencil,
  Trash2,
  Settings,
  Save,
  CheckCircle2,
  ShieldCheck,
  LogOut,
  AlertCircle
} from "lucide-react";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const supabase = createClient(supabaseUrl, supabaseKey);

type Promocion = {
  id: string;
  nombre: string;
  tipo: string;
  valor: number;
  fecha_inicio: string;
  fecha_fin: string;
  activa: boolean;
};

const obtenerFechaLocalHoy = () => {
  const ahora = new Date();
  const year = ahora.getFullYear();
  const month = String(ahora.getMonth() + 1).padStart(2, "0");
  const day = String(ahora.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const normalizarFecha = (fecha?: string | null) => (fecha ? fecha.slice(0, 10) : "");

export default function PromocionesPage() {
  const router = useRouter();
  const [promociones, setPromociones] = useState<Promocion[]>([]);
  const [cargando, setCargando] = useState(true);
  const [hoy, setHoy] = useState<string>("");

  const [puntosMeta, setPuntosMeta] = useState<number>(50);
  const [promoRetrasoId, setPromoRetrasoId] = useState<string>("");
  const [promoFidelidadId, setPromoFidelidadId] = useState<string>("");

  const [promoRetrasoGuardadoId, setPromoRetrasoGuardadoId] = useState<string>("");
  const [promoFidelidadGuardadoId, setPromoFidelidadGuardadoId] = useState<string>("");

  const [guardandoConfig, setGuardandoConfig] = useState(false);
  const [mensajeConfig, setMensajeConfig] = useState("");

  const [modalAbierto, setModalAbierto] = useState(false);
  const [errorModal, setErrorModal] = useState("");
  const [promoEditando, setPromoEditando] = useState<Partial<Promocion>>({
    tipo: "porcentaje",
    activa: true,
  });

  const esPromocionDisponible = (promo: Promocion, fechaHoy: string) => {
    if (!promo.activa) return false;
    const fin = normalizarFecha(promo.fecha_fin);
    if (fechaHoy && fin && fechaHoy > fin) return false;
    return true;
  };

  const cargarDatos = async (fechaActual?: string) => {
    setCargando(true);
    const fechaRef = fechaActual ?? hoy;

    const [{ data: promosData, error: promosError }, { data: configData }] = await Promise.all([
      supabase.from("promocion").select("*").order("fecha_inicio", { ascending: false }),
      supabase.from("configuracion_sistema").select("*").eq("id", 1).maybeSingle(),
    ]);

    const listaPromos: Promocion[] = promosData || [];

    if (promosError) console.error("Error al cargar:", promosError);
    else setPromociones(listaPromos);

    if (configData) {
      const promoRetraso = listaPromos.find((p) => p.id === configData.id_promocion_retraso);
      const promoFidelidad = listaPromos.find((p) => p.id === configData.id_promocion_fidelidad);

      const retrasoValido =
        promoRetraso && esPromocionDisponible(promoRetraso, fechaRef) ? promoRetraso.id : "";
      const fidelidadValida =
        promoFidelidad && esPromocionDisponible(promoFidelidad, fechaRef) ? promoFidelidad.id : "";

      setPuntosMeta(configData.puntos_meta ?? 50);
      setPromoRetrasoId(retrasoValido);
      setPromoFidelidadId(fidelidadValida);
      setPromoRetrasoGuardadoId(retrasoValido);
      setPromoFidelidadGuardadoId(fidelidadValida);
    }

    setCargando(false);
  };

  useEffect(() => {
    const fechaHoy = obtenerFechaLocalHoy();
    setHoy(fechaHoy);
    cargarDatos(fechaHoy);
  }, []);

  const desvincularPromocionDeReglas = async (promoId: string) => {
    const limpiarRetraso = promoRetrasoGuardadoId === promoId || promoRetrasoId === promoId;
    const limpiarFidelidad = promoFidelidadGuardadoId === promoId || promoFidelidadId === promoId;

    if (!limpiarRetraso && !limpiarFidelidad) return;

    const cambios: Record<string, any> = {
      actualizado_en: new Date().toISOString(),
    };
    if (limpiarRetraso) cambios.id_promocion_retraso = null;
    if (limpiarFidelidad) cambios.id_promocion_fidelidad = null;

    await supabase.from("configuracion_sistema").update(cambios).eq("id", 1);
  };

  const guardarConfiguracion = async (e: React.FormEvent) => {
    e.preventDefault();
    setMensajeConfig("");

    const promoFidelidadSel = promociones.find((p) => p.id === promoFidelidadId);
    const promoRetrasoSel = promociones.find((p) => p.id === promoRetrasoId);

    if (promoFidelidadId && (!promoFidelidadSel || !esPromocionDisponible(promoFidelidadSel, hoy))) {
      alert("No puedes asignar una promoción inactiva o vencida a Fidelidad.");
      return;
    }

    if (promoRetrasoId && (!promoRetrasoSel || !esPromocionDisponible(promoRetrasoSel, hoy))) {
      alert("No puedes asignar una promoción inactiva o vencida a Retraso.");
      return;
    }

    setGuardandoConfig(true);

    const { error } = await supabase
      .from("configuracion_sistema")
      .upsert({
        id: 1,
        puntos_meta: Math.max(1, Number(puntosMeta) || 50),
        id_promocion_retraso: promoRetrasoId || null,
        id_promocion_fidelidad: promoFidelidadId || null,
        actualizado_en: new Date().toISOString(),
      });

    setGuardandoConfig(false);

    if (error) {
      console.error("Error al guardar configuración:", error);
      alert("No se pudo guardar la configuración.");
    } else {
      setPromoRetrasoGuardadoId(promoRetrasoId);
      setPromoFidelidadGuardadoId(promoFidelidadId);
      setMensajeConfig("Configuración guardada correctamente");
      setTimeout(() => setMensajeConfig(""), 3000);
    }
  };

  const guardarPromocion = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorModal("");

    const inicio = normalizarFecha(promoEditando.fecha_inicio);
    const fin = normalizarFecha(promoEditando.fecha_fin);

    if (hoy && fin && fin < hoy) {
      setErrorModal("La fecha de fin no puede ser anterior al día de hoy.");
      return;
    }

    if (inicio && fin && fin < inicio) {
      setErrorModal("La fecha de fin no puede ser anterior a la fecha de inicio.");
      return;
    }

    if (promoEditando.id) {
      const { error } = await supabase
        .from("promocion")
        .update(promoEditando)
        .eq("id", promoEditando.id);
      if (error) {
        console.error("Error al actualizar:", error);
      } else if (!promoEditando.activa) {
        await desvincularPromocionDeReglas(promoEditando.id);
      }
    } else {
      const { error } = await supabase.from("promocion").insert([promoEditando]);
      if (error) console.error("Error al crear:", error);
    }

    setModalAbierto(false);
    cargarDatos();
  };

  const eliminarPromocion = async (id: string) => {
    if (!window.confirm("¿Seguro que deseas eliminar esta promoción?")) return;

    await desvincularPromocionDeReglas(id);

    const { error } = await supabase.from("promocion").delete().eq("id", id);
    if (error) console.error("Error al eliminar:", error);
    else cargarDatos();
  };

  const toggleActiva = async (promo: Promocion) => {
    const nuevoEstado = !promo.activa;

    const { error } = await supabase
      .from("promocion")
      .update({ activa: nuevoEstado })
      .eq("id", promo.id);

    if (error) {
      console.error("Error al cambiar estado:", error);
    } else {
      if (!nuevoEstado) {
        await desvincularPromocionDeReglas(promo.id);
      }
      cargarDatos();
    }
  };

  const abrirModalNuevo = () => {
    setErrorModal("");
    setPromoEditando({ tipo: "porcentaje", activa: true, valor: 0 });
    setModalAbierto(true);
  };

  const abrirModalEditar = (promo: Promocion) => {
    setErrorModal("");
    setPromoEditando({
      ...promo,
      fecha_inicio: normalizarFecha(promo.fecha_inicio),
      fecha_fin: normalizarFecha(promo.fecha_fin),
    });
    setModalAbierto(true);
  };

  const activas = promociones.filter((p) => p.activa);
  const inactivas = promociones.filter((p) => !p.activa);
  const todasOrdenadas = [...activas, ...inactivas];

  const minFechaFin =
    promoEditando.fecha_inicio && hoy
      ? promoEditando.fecha_inicio > hoy
        ? promoEditando.fecha_inicio
        : hoy
      : promoEditando.fecha_inicio || hoy;

  const formatearDescuento = (tipo: string, valor: number) => {
    if (tipo === "porcentaje") return `${valor}%`;
    return new Intl.NumberFormat("es-MX", {
      style: "currency",
      currency: "MXN",
      maximumFractionDigits: 0,
    }).format(valor);
  };

  if (cargando) {
    return (
      <div className="min-h-screen bg-stone-50 flex items-center justify-center text-stone-500 animate-pulse">
        Cargando panel...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-stone-50 flex flex-col">
      <header className="bg-stone-950 text-white border-b border-stone-800 px-4 sm:px-6 py-4 flex justify-between items-center shadow-sm">
        <div className="flex items-center gap-3 min-w-0">
          <ShieldCheck className="h-6 w-6 shrink-0 text-amber-400" />
          <h1 className="text-lg sm:text-xl font-bold tracking-wide truncate">
            Administración <span className="hidden sm:inline text-white/50 text-sm font-normal ml-2">| Promociones y Reglas</span>
          </h1>
        </div>
        <button
          onClick={() => router.push("/")}
          className="flex items-center gap-2 text-sm text-white/75 hover:text-white transition shrink-0"
        >
          <LogOut className="h-4 w-4" /> <span className="hidden sm:inline">Cerrar Sesión</span>
        </button>
      </header>

      <main className="flex-1 mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between mb-8">
          <div>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-stone-900">
              Promociones y lealtad
            </h2>
            <p className="mt-1 text-sm text-stone-600">
              {activas.length} activas · {inactivas.length} inactivas
            </p>
          </div>
          <button
            onClick={abrirModalNuevo}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-amber-500 px-5 py-3 text-sm font-bold text-stone-950 shadow-sm transition hover:bg-amber-400 active:scale-[0.98]"
          >
            <Plus className="h-5 w-5" /> Crear nueva promoción
          </button>
        </div>

        {/* TARJETA DE CONFIGURACIÓN DE REGLAS */}
        <section className="mb-10 rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
          <div className="flex items-center gap-2 mb-4">
            <Settings className="h-5 w-5 text-amber-600" />
            <h3 className="text-lg font-bold text-stone-900">
              Configuración de Reglas Automáticas
            </h3>
          </div>

          <form onSubmit={guardarConfiguracion} className="grid gap-4 md:grid-cols-4 items-end">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-stone-500 mb-1">
                Meta de Puntos
              </label>
              <input
                type="number"
                min="1"
                required
                value={puntosMeta}
                onChange={(e) => setPuntosMeta(Number(e.target.value))}
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:ring-2 focus:ring-amber-500 outline-none bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-stone-500 mb-1">
                Cupón por Fidelidad
              </label>
              <select
                value={promoFidelidadId}
                onChange={(e) => setPromoFidelidadId(e.target.value)}
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:ring-2 focus:ring-amber-500 outline-none bg-white"
              >
                <option value="">-- Automático (20% por defecto) --</option>
                {todasOrdenadas.map((p) => {
                  const vencida = Boolean(hoy && p.fecha_fin && hoy > normalizarFecha(p.fecha_fin));
                  const noDisponible = !p.activa || vencida;
                  const etiqueta = !p.activa ? " (Inactiva)" : vencida ? " (Vencida)" : "";
                  return (
                    <option key={p.id} value={p.id} disabled={noDisponible}>
                      {p.nombre} ({formatearDescuento(p.tipo, p.valor)}){etiqueta}
                    </option>
                  );
                })}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-stone-500 mb-1">
                Cupón por Retraso (15 min)
              </label>
              <select
                value={promoRetrasoId}
                onChange={(e) => setPromoRetrasoId(e.target.value)}
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:ring-2 focus:ring-amber-500 outline-none bg-white"
              >
                <option value="">-- Primera promoción activa --</option>
                {todasOrdenadas.map((p) => {
                  const vencida = Boolean(hoy && p.fecha_fin && hoy > normalizarFecha(p.fecha_fin));
                  const noDisponible = !p.activa || vencida;
                  const etiqueta = !p.activa ? " (Inactiva)" : vencida ? " (Vencida)" : "";
                  return (
                    <option key={p.id} value={p.id} disabled={noDisponible}>
                      {p.nombre} ({formatearDescuento(p.tipo, p.valor)}){etiqueta}
                    </option>
                  );
                })}
              </select>
            </div>

            <div>
              <button
                type="submit"
                disabled={guardandoConfig}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-stone-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-stone-800 disabled:opacity-50"
              >
                <Save className="h-4 w-4" />
                {guardandoConfig ? "Guardando..." : "Guardar reglas"}
              </button>
            </div>
          </form>

          {mensajeConfig && (
            <div className="mt-3 flex items-center gap-1.5 text-xs font-medium text-emerald-600">
              <CheckCircle2 className="h-4 w-4" />
              {mensajeConfig}
            </div>
          )}
        </section>

        {/* LISTA DE PROMOCIONES */}
        {promociones.length === 0 ? (
          <div className="flex flex-col items-center rounded-2xl border border-dashed border-stone-300 bg-white px-6 py-16 text-center">
            <Ticket className="h-10 w-10 text-stone-400 mb-4" />
            <h3 className="text-lg font-semibold text-stone-900">Aún no hay promociones</h3>
            <p className="mt-1 text-sm text-stone-600">Crea tu primera promoción para empezar.</p>
          </div>
        ) : (
          <div className="space-y-10">
            {activas.length > 0 && (
              <section>
                <h3 className="mb-4 text-lg font-semibold text-stone-900">
                  Activas ({activas.length})
                </h3>
                <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                  {activas.map((p) => {
                    const vencida = Boolean(hoy && p.fecha_fin && hoy > normalizarFecha(p.fecha_fin));
                    return (
                      <TarjetaPromocion
                        key={p.id}
                        promo={p}
                        esRetraso={!vencida && p.id === promoRetrasoGuardadoId}
                        esFidelidad={!vencida && p.id === promoFidelidadGuardadoId}
                        esVencida={vencida}
                        onEdit={abrirModalEditar}
                        onDelete={eliminarPromocion}
                        onToggle={toggleActiva}
                        format={formatearDescuento}
                      />
                    );
                  })}
                </ul>
              </section>
            )}

            {inactivas.length > 0 && (
              <section>
                <h3 className="mb-4 text-lg font-semibold text-stone-900">
                  Inactivas ({inactivas.length})
                </h3>
                <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                  {inactivas.map((p) => {
                    const vencida = Boolean(hoy && p.fecha_fin && hoy > normalizarFecha(p.fecha_fin));
                    return (
                      <TarjetaPromocion
                        key={p.id}
                        promo={p}
                        esRetraso={false}
                        esFidelidad={false}
                        esVencida={vencida}
                        onEdit={abrirModalEditar}
                        onDelete={eliminarPromocion}
                        onToggle={toggleActiva}
                        format={formatearDescuento}
                      />
                    );
                  })}
                </ul>
              </section>
            )}
          </div>
        )}

        {/* MODAL / FORMULARIO */}
        {modalAbierto && (
          <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50">
            <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden">
              <div className="px-6 py-4 border-b border-stone-200 bg-stone-50">
                <h3 className="text-lg font-bold text-stone-900">
                  {promoEditando.id ? "Editar Promoción" : "Nueva Promoción"}
                </h3>
              </div>
              <form onSubmit={guardarPromocion} className="p-6 space-y-4">
                <div>
                  <label className="block text-sm font-medium text-stone-700 mb-1">
                    Nombre de la promoción
                  </label>
                  <input
                    required
                    type="text"
                    value={promoEditando.nombre || ""}
                    onChange={(e) =>
                      setPromoEditando({ ...promoEditando, nombre: e.target.value })
                    }
                    className="w-full border border-stone-300 rounded-lg p-2 text-stone-900 focus:ring-2 focus:ring-amber-500 outline-none bg-white"
                    placeholder="Ej. Recompensa Cliente Frecuente"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-stone-700 mb-1">Tipo</label>
                    <select
                      value={promoEditando.tipo}
                      onChange={(e) =>
                        setPromoEditando({ ...promoEditando, tipo: e.target.value })
                      }
                      className="w-full border border-stone-300 rounded-lg p-2 bg-white text-stone-900 outline-none"
                    >
                      <option value="porcentaje">Porcentaje (%)</option>
                      <option value="monto_fijo">Monto Fijo ($)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-stone-700 mb-1">Valor</label>
                    <input
                      required
                      type="number"
                      min="1"
                      value={promoEditando.valor || ""}
                      onChange={(e) =>
                        setPromoEditando({ ...promoEditando, valor: Number(e.target.value) })
                      }
                      className="w-full border border-stone-300 rounded-lg p-2 text-stone-900 bg-white outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-stone-700 mb-1">
                      Fecha de Inicio
                    </label>
                    <input
                      required
                      type="date"
                      value={promoEditando.fecha_inicio || ""}
                      onChange={(e) => {
                        setErrorModal("");
                        setPromoEditando({ ...promoEditando, fecha_inicio: e.target.value });
                      }}
                      className="w-full border border-stone-300 rounded-lg p-2 text-stone-900 bg-white outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-stone-700 mb-1">
                      Fecha de Fin
                    </label>
                    <input
                      required
                      type="date"
                      min={minFechaFin || undefined}
                      value={promoEditando.fecha_fin || ""}
                      onChange={(e) => {
                        setErrorModal("");
                        setPromoEditando({ ...promoEditando, fecha_fin: e.target.value });
                      }}
                      className="w-full border border-stone-300 rounded-lg p-2 text-stone-900 bg-white outline-none"
                    />
                  </div>
                </div>

                {errorModal && (
                  <div className="flex items-center gap-2 p-2.5 bg-rose-50 text-rose-700 text-xs font-medium rounded-lg border border-rose-200">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>{errorModal}</span>
                  </div>
                )}

                <div className="flex items-center gap-2 mt-2">
                  <input
                    type="checkbox"
                    id="activa"
                    checked={promoEditando.activa}
                    onChange={(e) =>
                      setPromoEditando({ ...promoEditando, activa: e.target.checked })
                    }
                    className="rounded text-amber-600 w-4 h-4"
                  />
                  <label htmlFor="activa" className="text-sm text-stone-700">
                    Promoción activa inmediatamente
                  </label>
                </div>

                <div className="flex justify-end gap-3 mt-6">
                  <button
                    type="button"
                    onClick={() => setModalAbierto(false)}
                    className="px-4 py-2 text-stone-600 hover:bg-stone-100 rounded-lg transition"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 bg-stone-900 hover:bg-stone-800 text-white font-semibold rounded-lg transition"
                  >
                    Guardar
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

/* --- COMPONENTE TARJETA --- */
function TarjetaPromocion({
  promo,
  esRetraso,
  esFidelidad,
  esVencida,
  onEdit,
  onDelete,
  onToggle,
  format,
}: any) {
  const esPorcentaje = promo.tipo === "porcentaje";
  const Icono = esPorcentaje ? Percent : BadgeDollarSign;

  return (
    <li
      className={`flex flex-col overflow-hidden rounded-2xl border bg-white shadow-sm transition ${
        promo.activa ? "border-stone-200" : "border-stone-200 opacity-75"
      }`}
    >
      <div className={`h-1.5 ${promo.activa ? "bg-amber-500" : "bg-stone-300"}`} />
      <div className="flex flex-1 flex-col gap-4 p-5">
        <div className="flex items-start justify-between gap-3">
          <h4 className="text-base font-semibold leading-snug text-stone-900 truncate">
            {promo.nombre}
          </h4>

          <button
            onClick={() => onToggle(promo)}
            title={promo.activa ? "Clic para desactivar" : "Clic para activar"}
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium transition-transform hover:scale-105 ${
              promo.activa ? "bg-emerald-100 text-emerald-800" : "bg-stone-100 text-stone-600"
            }`}
          >
            {promo.activa ? <CircleCheck className="h-3.5 w-3.5" /> : <CircleX className="h-3.5 w-3.5" />}
            {promo.activa ? "Activa" : "Inactiva"}
          </button>
        </div>

        {(esRetraso || esFidelidad || esVencida) && (
          <div className="flex flex-wrap gap-1.5">
            {esFidelidad && (
              <span className="rounded-md bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900">
                Asignada a Fidelidad
              </span>
            )}
            {esRetraso && (
              <span className="rounded-md bg-stone-200 px-2 py-0.5 text-xs font-semibold text-stone-800">
                Asignada a Retraso
              </span>
            )}
            {esVencida && (
              <span className="rounded-md bg-rose-100 px-2 py-0.5 text-xs font-semibold text-rose-700">
                Vencida
              </span>
            )}
          </div>
        )}

        <div className="flex items-center gap-3">
          <span
            className={`flex h-11 w-11 items-center justify-center rounded-xl ${
              promo.activa ? "bg-amber-100 text-amber-800" : "bg-stone-100 text-stone-500"
            }`}
          >
            <Icono className="h-5 w-5" />
          </span>
          <div>
            <p
              className={`text-3xl font-bold tabular-nums ${
                promo.activa ? "text-stone-900" : "text-stone-400"
              }`}
            >
              {format(promo.tipo, promo.valor)}
            </p>
            <p className="text-sm text-stone-500">
              {esPorcentaje ? "de descuento" : "de descuento fijo"}
            </p>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between border-t border-dashed border-stone-200 bg-stone-50 px-5 py-3">
        <div className="flex items-center gap-2 text-xs text-stone-500">
          <CalendarDays className="h-4 w-4" />
          <span>
            {promo.fecha_inicio} al {promo.fecha_fin}
          </span>
        </div>
        <div className="flex gap-1">
          <button
            onClick={() => onEdit(promo)}
            title="Editar"
            className="p-1.5 text-stone-400 hover:text-amber-700 hover:bg-amber-50 rounded-md transition"
          >
            <Pencil className="h-4 w-4" />
          </button>
          <button
            onClick={() => onDelete(promo.id)}
            title="Eliminar"
            className="p-1.5 text-stone-400 hover:text-red-600 hover:bg-red-50 rounded-md transition"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>
    </li>
  );
}