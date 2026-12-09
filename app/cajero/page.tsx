"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@supabase/supabase-js";
import { Html5Qrcode } from "html5-qrcode";
import { ShoppingBag, LogOut, TicketPercent, CheckCircle2, XCircle, Trash2, QrCode, CameraOff, Award } from "lucide-react";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const supabase = createClient(supabaseUrl, supabaseKey);

const MENU_MOCK = [
  { id: 1, nombre: "Tacos al Pastor (Orden)", precio: 85 },
  { id: 2, nombre: "Pizza Pepperoni", precio: 190 },
  { id: 3, nombre: "Refresco de Cola 600ml", precio: 35 },
  { id: 4, nombre: "Rebanada de Pastel", precio: 65 },
];

type ItemCarrito = { id: number; nombre: string; precio: number; cantidad: number };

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

export default function CajeroPage() {
  const router = useRouter();
  const [carrito, setCarrito] = useState<ItemCarrito[]>([]);
  const [clienteId, setClienteId] = useState<string>("");
  const [puntosMeta, setPuntosMeta] = useState<number>(50);

  const [codigoInput, setCodigoInput] = useState("");
  const [descuentoAplicado, setDescuentoAplicado] = useState<any>(null);
  const [cuponIdUsado, setCuponIdUsado] = useState<string | null>(null);
  const [mensajeCupon, setMensajeCupon] = useState({ texto: "", tipo: "" });
  const [cargandoCupon, setCargandoCupon] = useState(false);
  const [estadoFidelidad, setEstadoFidelidad] = useState<EstadoFidelidad>({ puntos: 0, cupon: null });
  const [escaneando, setEscaneando] = useState(false);

  useEffect(() => {
    supabase
      .from("configuracion_sistema")
      .select("puntos_meta")
      .eq("id", 1)
      .maybeSingle()
      .then(({ data }) => {
        if (data?.puntos_meta) setPuntosMeta(data.puntos_meta);
      });
  }, []);

  const cargarFidelidad = async (id: string) => {
    if (!id.trim()) {
      setEstadoFidelidad({ puntos: 0, cupon: null });
      return;
    }
    const { data, error } = await supabase
      .from("puntos_fidelidad")
      .select("puntos")
      .eq("cliente_id", id.trim())
      .single();

    if (!error && data) {
      setEstadoFidelidad({ puntos: data.puntos || 0, cupon: null });
    } else {
      setEstadoFidelidad({ puntos: 0, cupon: null });
    }
  };

  const registrarFidelidad = async (monto: number) => {
    if (!clienteId.trim() || monto <= 0) return null;

    try {
      const response = await fetch("/api/fidelidad", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cliente_id: clienteId.trim(),
          monto: monto,
          concepto: "Compra en punto de venta"
        }),
      });

      const result = await response.json();
      if (result.ok) {
        if (result.puntos_meta) setPuntosMeta(result.puntos_meta);
        setEstadoFidelidad({
          puntos: result.puntos_actuales,
          cupon: result.cupon_automatico
            ? {
                codigo: result.cupon_automatico.codigo,
                tipo: result.cupon_automatico.tipo,
                valor: result.cupon_automatico.valor,
              }
            : null,
        });
        return result;
      }
    } catch (e) {
      console.error("Error al registrar fidelidad:", e);
    }
    return null;
  };

  const agregarAlCarrito = (producto: any) => {
    setCarrito(prev => {
      const existe = prev.find(item => item.id === producto.id);
      if (existe) {
        return prev.map(item => item.id === producto.id ? { ...item, cantidad: item.cantidad + 1 } : item);
      }
      return [...prev, { ...producto, cantidad: 1 }];
    });
  };

  const limpiarCarrito = () => {
    setCarrito([]);
    setDescuentoAplicado(null);
    setCuponIdUsado(null);
    setCodigoInput("");
    setMensajeCupon({ texto: "", tipo: "" });
  };

  const subtotal = carrito.reduce((sum, item) => sum + (item.precio * item.cantidad), 0);

  let montoDescuento = 0;
  if (descuentoAplicado) {
    if (descuentoAplicado.tipo === "porcentaje") {
      montoDescuento = subtotal * (descuentoAplicado.valor / 100);
    } else {
      montoDescuento = descuentoAplicado.valor;
    }
  }

  const total = Math.max(0, subtotal - montoDescuento);

  const validarCodigo = async (codigoAValidar: string) => {
    const texto = codigoAValidar.trim();
    if (!texto) return;

    setCargandoCupon(true);
    setMensajeCupon({ texto: "", tipo: "" });

    const hoy = obtenerFechaLocalHoy();

    const { data: cuponData } = await supabase
      .from("cupon")
      .select("id, codigo, promocion(nombre, tipo, valor, activa, fecha_inicio, fecha_fin)")
      .ilike("codigo", texto)
      .single();

    if (cuponData && cuponData.promocion) {
      const promo: any = Array.isArray(cuponData.promocion)
        ? cuponData.promocion[0]
        : cuponData.promocion;

      if (promo) {
        const inicio = normalizarFecha(promo.fecha_inicio);
        const fin = normalizarFecha(promo.fecha_fin);

        if (fin && hoy > fin) {
          setMensajeCupon({ texto: "Este cupón ya venció y no puede aplicarse.", tipo: "error" });
          setDescuentoAplicado(null);
          setCuponIdUsado(null);
          setCargandoCupon(false);
          return;
        }

        if (inicio && hoy < inicio) {
          setMensajeCupon({ texto: "Este cupón aún no está vigente.", tipo: "error" });
          setDescuentoAplicado(null);
          setCuponIdUsado(null);
          setCargandoCupon(false);
          return;
        }

        setDescuentoAplicado(promo);
        setCuponIdUsado(cuponData.id);
        setMensajeCupon({ texto: `¡Cupón ${cuponData.codigo} aplicado con éxito!`, tipo: "exito" });
        setCargandoCupon(false);
        return;
      }
    }

    const { data, error } = await supabase
      .from("promocion")
      .select("*")
      .eq("activa", true)
      .ilike("nombre", texto)
      .single();

    if (error || !data) {
      setMensajeCupon({ texto: "Cupón no válido, inactivo o expirado.", tipo: "error" });
      setDescuentoAplicado(null);
      setCuponIdUsado(null);
    } else {
      const inicio = normalizarFecha(data.fecha_inicio);
      const fin = normalizarFecha(data.fecha_fin);

      if (fin && hoy > fin) {
        setMensajeCupon({ texto: "Esta promoción ya venció y no puede aplicarse.", tipo: "error" });
        setDescuentoAplicado(null);
        setCuponIdUsado(null);
      } else if (inicio && hoy < inicio) {
        setMensajeCupon({ texto: "Esta promoción aún no está vigente.", tipo: "error" });
        setDescuentoAplicado(null);
        setCuponIdUsado(null);
      } else {
        setDescuentoAplicado(data);
        setCuponIdUsado(null);
        setMensajeCupon({ texto: "¡Promoción aplicada con éxito!", tipo: "exito" });
      }
    }
    setCargandoCupon(false);
  };

  const aplicarCupon = async (e: React.FormEvent) => {
    e.preventDefault();
    await validarCodigo(codigoInput);
  };

  useEffect(() => {
    if (!escaneando) return;

    const html5QrCode = new Html5Qrcode("lector-qr");

    html5QrCode
      .start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 200, height: 200 } },
        (textoEscaneado) => {
          html5QrCode.stop().then(() => html5QrCode.clear()).catch(() => {});
          setEscaneando(false);
          setCodigoInput(textoEscaneado);
          validarCodigo(textoEscaneado);
        },
        () => {}
      )
      .catch(() => {
        setMensajeCupon({ texto: "No se pudo acceder a la cámara. Revisa los permisos del navegador.", tipo: "error" });
        setEscaneando(false);
      });

    return () => {
      if (html5QrCode.isScanning) {
        html5QrCode.stop().then(() => html5QrCode.clear()).catch(() => {});
      }
    };
  }, [escaneando]);

  const cobrarOrden = async () => {
    if (cuponIdUsado) {
      await supabase.from("cupon").delete().eq("id", cuponIdUsado);
    }

    const resultadoFidelidad = await registrarFidelidad(Math.round(subtotal));

    let mensaje = `¡Orden cobrada con éxito por $${total.toFixed(2)} MXN!`;

    if (resultadoFidelidad?.cupon_automatico) {
      mensaje += `\n\n🎉 ¡Generado cupón de descuento automático!`;
      mensaje += `\nCódigo: ${resultadoFidelidad.cupon_automatico.codigo}`;
      mensaje += `\nDescuento: ${resultadoFidelidad.cupon_automatico.valor}%`;
    } else if (resultadoFidelidad?.puntos_ganados > 0) {
      mensaje += `\n\n+${resultadoFidelidad.puntos_ganados} puntos ganados (Total: ${resultadoFidelidad.puntos_actuales} pts)`;
    }

    alert(mensaje);
    limpiarCarrito();
  };

  return (
    <div className="min-h-screen bg-stone-50 flex flex-col">
      <header className="bg-stone-950 text-white border-b border-stone-800 px-4 sm:px-6 py-4 flex justify-between items-center shadow-sm">
        <div className="flex items-center gap-3 min-w-0">
          <ShoppingBag className="h-6 w-6 shrink-0 text-amber-400" />
          <h1 className="text-lg sm:text-xl font-bold tracking-wide truncate">
            Punto de Venta <span className="hidden sm:inline text-white/50 text-sm font-normal ml-2">| Vista de Cajero</span>
          </h1>
        </div>
        <button
          onClick={() => router.push("/")}
          className="flex items-center gap-2 text-sm text-white/75 hover:text-white transition shrink-0"
        >
          <LogOut className="h-4 w-4" /> <span className="hidden sm:inline">Cerrar Sesión</span>
        </button>
      </header>

      <main className="flex-1 flex flex-col lg:flex-row">
        <div className="flex-1 flex flex-col">
          <section className="bg-gradient-to-r from-stone-900 via-stone-800 to-stone-900 text-white p-4 sm:p-5 shadow-sm">
            <div className="max-w-3xl mx-auto">
              <div className="flex items-center justify-between flex-wrap gap-4">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 bg-amber-500/20 text-amber-400 rounded-full flex items-center justify-center">
                    <Award className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-xs text-amber-200/80">Puntos del cliente</p>
                    <p className="text-xl font-bold">
                      {clienteId ? `${estadoFidelidad.puntos} / ${puntosMeta} pts` : "Ingresa correo del cliente"}
                    </p>
                  </div>
                </div>
                <div className="w-full sm:w-48">
                  <div className="bg-white/15 h-2.5 rounded-full overflow-hidden">
                    <div
                      className="bg-amber-400 h-full transition-all duration-300"
                      style={{ width: `${Math.min(100, (estadoFidelidad.puntos / puntosMeta) * 100)}%` }}
                    />
                  </div>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-3">
                <div>
                  <label className="text-xs text-amber-200/80">Correo o ID del Cliente (para sumar puntos)</label>
                  <input
                    type="email"
                    value={clienteId}
                    onChange={(e) => {
                      setClienteId(e.target.value);
                      cargarFidelidad(e.target.value);
                    }}
                    placeholder="cliente@correo.com"
                    className="w-full mt-1 px-3 py-2 rounded-lg text-stone-900 focus:ring-2 focus:ring-amber-500 outline-none bg-white text-sm"
                  />
                </div>
                {estadoFidelidad.cupon && (
                  <div className="bg-amber-500/20 border border-amber-400/30 rounded-xl p-3 text-sm text-amber-100">
                    <span className="font-medium">✓ ¡Cupón automático generado!</span>
                    <div className="mt-1 font-mono text-xs text-white">{estadoFidelidad.cupon.codigo}</div>
                  </div>
                )}
              </div>
            </div>
          </section>

          <section className="p-4 sm:p-6">
            <h2 className="text-lg font-bold text-stone-800 mb-4">Menú Rápido</h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
              {MENU_MOCK.map(prod => (
                <button
                  key={prod.id}
                  onClick={() => agregarAlCarrito(prod)}
                  className="bg-white p-4 rounded-xl shadow-sm border border-stone-200 hover:border-amber-500 hover:shadow-md transition text-left flex flex-col justify-between h-28 sm:h-32 active:scale-95"
                >
                  <span className="font-semibold text-stone-800 leading-tight text-sm sm:text-base">{prod.nombre}</span>
                  <span className="text-amber-700 font-bold">${prod.precio.toFixed(2)}</span>
                </button>
              ))}
            </div>
          </section>
        </div>

        <aside className="w-full lg:w-96 bg-white border-t lg:border-t-0 lg:border-l border-stone-200 flex flex-col shadow-xl z-10">
          <div className="p-5 border-b border-stone-100 bg-stone-50">
            <h2 className="font-bold text-stone-800 text-lg flex justify-between items-center">
              Orden Actual
              {carrito.length > 0 && (
                <button onClick={limpiarCarrito} className="text-rose-500 hover:bg-rose-50 p-1.5 rounded-md transition" title="Limpiar orden">
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </h2>
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-4 min-h-[140px]">
            {carrito.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-stone-400 py-6">
                <ShoppingBag className="h-10 w-10 mb-2 opacity-20" />
                <p className="text-sm">La orden está vacía</p>
              </div>
            ) : (
              carrito.map(item => (
                <div key={item.id} className="flex justify-between items-center text-sm">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="bg-stone-100 text-stone-600 font-medium px-2 py-0.5 rounded text-xs shrink-0">{item.cantidad}x</span>
                    <span className="text-stone-800 truncate">{item.nombre}</span>
                  </div>
                  <span className="font-medium text-stone-800 shrink-0 ml-2">${(item.precio * item.cantidad).toFixed(2)}</span>
                </div>
              ))
            )}
          </div>

          <div className="p-5 bg-stone-50 border-t border-stone-200 space-y-4">
            <form onSubmit={aplicarCupon} className="space-y-2">
              <div className="flex justify-between items-center">
                <label className="text-xs font-semibold uppercase text-stone-500 tracking-wider">Código de Promoción</label>
                <button
                  type="button"
                  disabled={carrito.length === 0}
                  onClick={() => setEscaneando(!escaneando)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 hover:text-amber-900 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  {escaneando ? (
                    <>
                      <CameraOff className="h-3.5 w-3.5" /> Cerrar cámara
                    </>
                  ) : (
                    <>
                      <QrCode className="h-3.5 w-3.5" /> Escanear QR
                    </>
                  )}
                </button>
              </div>

              {escaneando && (
                <div className="overflow-hidden rounded-lg border border-stone-300 bg-black">
                  <div id="lector-qr" className="w-full" />
                </div>
              )}

              <div className="flex gap-2">
                <div className="relative flex-1">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <TicketPercent className="h-4 w-4 text-stone-400" />
                  </div>
                  <input
                    type="text"
                    value={codigoInput}
                    onChange={(e) => setCodigoInput(e.target.value)}
                    disabled={carrito.length === 0}
                    placeholder="Ej. RETRASO-A7X9"
                    className="w-full pl-9 pr-3 py-2 border border-stone-300 rounded-lg text-sm focus:ring-2 focus:ring-amber-500 outline-none disabled:bg-stone-100 disabled:cursor-not-allowed text-stone-900 bg-white"
                  />
                </div>
                <button
                  type="submit"
                  disabled={carrito.length === 0 || !codigoInput.trim() || cargandoCupon}
                  className="bg-stone-900 hover:bg-black text-white px-4 rounded-lg text-sm font-medium transition disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Aplicar
                </button>
              </div>

              {mensajeCupon.texto && (
                <div className={`flex items-center gap-1.5 text-xs font-medium mt-1 ${mensajeCupon.tipo === 'exito' ? 'text-emerald-600' : 'text-rose-600'}`}>
                  {mensajeCupon.tipo === 'exito' ? <CheckCircle2 className="h-3.5 w-3.5" /> : <XCircle className="h-3.5 w-3.5" />}
                  {mensajeCupon.texto}
                </div>
              )}
            </form>

            <hr className="border-stone-200 border-dashed" />

            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-stone-600">
                <span>Subtotal</span>
                <span>${subtotal.toFixed(2)}</span>
              </div>

              {descuentoAplicado && (
                <div className="flex justify-between text-emerald-700 font-medium bg-emerald-50 px-2 py-1 -mx-2 rounded">
                  <span>Descuento ({descuentoAplicado.tipo === 'porcentaje' ? `${descuentoAplicado.valor}%` : `$${descuentoAplicado.valor}`})</span>
                  <span>-${montoDescuento.toFixed(2)}</span>
                </div>
              )}
            </div>

            <div className="flex justify-between items-center pt-2">
              <span className="text-lg font-bold text-stone-900">Total</span>
              <span className="text-2xl font-black text-amber-700">${total.toFixed(2)}</span>
            </div>

            <button
              onClick={cobrarOrden}
              disabled={carrito.length === 0}
              className="w-full mt-4 bg-amber-500 hover:bg-amber-400 text-stone-950 font-bold py-3 rounded-xl transition shadow-sm active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100"
            >
              Cobrar Orden
            </button>
          </div>
        </aside>
      </main>
    </div>
  );
}