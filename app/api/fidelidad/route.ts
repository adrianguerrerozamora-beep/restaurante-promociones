import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { cliente_id, monto, concepto } = body;

    if (!cliente_id || !monto || !concepto) {
      return NextResponse.json({ error: "Faltan campos requeridos" }, { status: 400 });
    }

    // 1. Leer configuración del administrador
    const { data: config } = await supabase
      .from("configuracion_sistema")
      .select("puntos_meta, id_promocion_fidelidad")
      .eq("id", 1)
      .maybeSingle();

    const puntosMeta = config?.puntos_meta || 50;
    const puntosGanados = Math.floor((Number(monto) / 100) * 10);

    // 2. Insertar en historial
    const { error: historialError } = await supabase.from("historial_puntos").insert([
      {
        cliente_id,
        puntos_ganados: puntosGanados,
        concepto,
        fecha: new Date().toISOString(),
      },
    ]);

    if (historialError) throw historialError;

    // 3. Buscar o crear registro en puntos_fidelidad
    const { data: datosActuales } = await supabase
      .from("puntos_fidelidad")
      .select("puntos")
      .eq("cliente_id", cliente_id)
      .maybeSingle();

    let nuevosPuntos = puntosGanados;
    if (!datosActuales) {
      const { error: insertError } = await supabase.from("puntos_fidelidad").insert([
        { cliente_id, puntos: puntosGanados },
      ]);
      if (insertError) throw insertError;
    } else {
      nuevosPuntos = (datosActuales.puntos || 0) + puntosGanados;
      const { error: updateError } = await supabase
        .from("puntos_fidelidad")
        .update({ puntos: nuevosPuntos })
        .eq("cliente_id", cliente_id);
      if (updateError) throw updateError;
    }

    // 4. Verificar si alcanza la meta configurada por el admin
    let cuponCreado = null;
    let puntosFinales = nuevosPuntos;

    if (nuevosPuntos >= puntosMeta) {
      let idPromocion = config?.id_promocion_fidelidad || null;
      let tipoPromo = "porcentaje";
      let valorPromo = 20;

      // Si el admin eligió una promoción específica, la usamos
      if (idPromocion) {
        const { data: promoElegida } = await supabase
          .from("promocion")
          .select("id, tipo, valor")
          .eq("id", idPromocion)
          .eq("activa", true)
          .maybeSingle();

        if (promoElegida) {
          idPromocion = promoElegida.id;
          tipoPromo = promoElegida.tipo;
          valorPromo = promoElegida.valor;
        } else {
          idPromocion = null;
        }
      }

      // Respaldo: si no eligió ninguna, usar o crear "Canje de Puntos"
      if (!idPromocion) {
        const { data: promoCanjeo } = await supabase
          .from("promocion")
          .select("id, tipo, valor")
          .eq("nombre", "Canje de Puntos")
          .eq("activa", true)
          .maybeSingle();

        if (promoCanjeo) {
          idPromocion = promoCanjeo.id;
          tipoPromo = promoCanjeo.tipo;
          valorPromo = promoCanjeo.valor;
        } else {
          const { data: nuevaPromo, error: creaPromoError } = await supabase
            .from("promocion")
            .insert([
              {
                nombre: "Canje de Puntos",
                tipo: "porcentaje",
                valor: 20,
                fecha_inicio: new Date().toISOString().split("T")[0],
                fecha_fin: "2099-12-31",
                activa: true,
              },
            ])
            .select("id")
            .single();

          if (creaPromoError) throw creaPromoError;
          idPromocion = nuevaPromo.id;
        }
      }

      const codigo = `PUNTOS-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
      const { data: nuevoCupon, error: cuponError } = await supabase
        .from("cupon")
        .insert([
          {
            codigo,
            id_promocion: idPromocion,
            limite_usos_por_usuario: 1,
          },
        ])
        .select()
        .single();

      if (cuponError) throw cuponError;

      // Restamos la meta en lugar de reiniciar a 0
      puntosFinales = nuevosPuntos - puntosMeta;

      await supabase
        .from("puntos_fidelidad")
        .update({ puntos: puntosFinales, cupon_id: nuevoCupon.id })
        .eq("cliente_id", cliente_id);

      cuponCreado = {
        id: nuevoCupon.id,
        codigo: nuevoCupon.codigo,
        tipo: tipoPromo,
        valor: valorPromo,
      };
    }

    return NextResponse.json({
      ok: true,
      puntos_ganados: puntosGanados,
      puntos_actuales: puntosFinales,
      puntos_meta: puntosMeta,
      cupon_automatico: cuponCreado,
    });
  } catch (error) {
    console.error("Error en fidelidad:", error);
    return NextResponse.json({ error: "Error interno del servidor" }, { status: 500 });
  }
}

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const clienteId = url.searchParams.get("cliente_id");

    if (!clienteId) {
      return NextResponse.json({ error: "cliente_id requerido" }, { status: 400 });
    }

    const [{ data, error }, { data: config }] = await Promise.all([
      supabase
        .from("puntos_fidelidad")
        .select("puntos, cupon_id")
        .eq("cliente_id", clienteId)
        .maybeSingle(),
      supabase
        .from("configuracion_sistema")
        .select("puntos_meta")
        .eq("id", 1)
        .maybeSingle(),
    ]);

    if (error) throw error;

    const puntosMeta = config?.puntos_meta || 50;

    if (!data) {
      return NextResponse.json({ puntos: 0, puntos_meta: puntosMeta, cupon: null });
    }

    let cuponInfo = null;
    if (data.cupon_id) {
      const { data: cupon, error: cuponError } = await supabase
        .from("cupon")
        .select("codigo, promocion(id, nombre, tipo, valor)")
        .eq("id", data.cupon_id)
        .maybeSingle();

      if (!cuponError && cupon) {
        const promo: any = Array.isArray(cupon.promocion)
          ? cupon.promocion[0]
          : cupon.promocion;

        cuponInfo = {
          codigo: cupon.codigo,
          tipo: promo?.tipo || "porcentaje",
          valor: promo?.valor || 20,
        };
      }
    }

    return NextResponse.json({
      puntos: data.puntos || 0,
      puntos_meta: puntosMeta,
      cupon: cuponInfo,
    });
  } catch (error) {
    console.error("Error al obtener puntos:", error);
    return NextResponse.json({ error: "Error interno del servidor" }, { status: 500 });
  }
}