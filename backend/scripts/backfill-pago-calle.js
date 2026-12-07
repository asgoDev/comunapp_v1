import "dotenv/config";
import mongoose from "mongoose";
import Habitante from "../src/modules/habitantes/habitante.model.js";
import PagoBombona from "../src/modules/bombonas/pagoBombona.model.js";

/**
 * Backfill de `calle` en pagos históricos de bombonas.
 *
 * Causa: `pagoBombonaSchema` no declaraba `calle`, así que Mongoose descartaba
 * el valor escrito por el servicio y los pagos anteriores quedaron sin calle.
 *
 * Por defecto es una SIMULACIÓN (dry-run): solo reporta. Con `--apply` escribe
 * la calle resuelta. La resolución es best-effort: se busca en `Habitante` por
 * la misma comunidad y número de casa; solo se escribe cuando el conjunto de
 * calles distintas es exactamente una.
 */

const APPLY_CHANGES = process.argv.includes("--apply");
// Límite de seguridad por ejecución para no recorrer una colección completa.
const MAX_EVALUADOS = 10000;
// Muestras por categoría que se imprimen en el reporte.
const MAX_MUESTRAS = 10;

const sinCalle = { $or: [{ calle: null }, { calle: "" }] };

const resolverCalle = async (pago) => {
  const habitantes = await Habitante.find({
    comunidad: pago.comunidad,
    numeroCasa: pago.numeroCasa,
  })
    .select("calle")
    .lean();

  return [...new Set(
    habitantes
      .map((habitante) => String(habitante.calle ?? "").trim())
      .filter((calle) => calle.length > 0),
  )];
};

const main = async () => {
  if (!process.env.MONGO_URI) {
    throw new Error("MONGO_URI no está configurada.");
  }

  await mongoose.connect(process.env.MONGO_URI);
  try {
    const pendientes = await PagoBombona.find(sinCalle)
      .select("jornada comunidad numeroCasa")
      .sort({ createdAt: 1 })
      .limit(MAX_EVALUADOS)
      .lean();

    const totales = {
      evaluados: pendientes.length,
      resolubles: 0,
      ambiguos: 0,
      sinCoincidencia: 0,
      actualizados: 0,
    };
    const muestras = { ambiguos: [], sinCoincidencia: [] };

    for (const pago of pendientes) {
      const calles = await resolverCalle(pago);

      if (calles.length === 0) {
        totales.sinCoincidencia += 1;
        if (muestras.sinCoincidencia.length < MAX_MUESTRAS) {
          muestras.sinCoincidencia.push(`${pago.numeroCasa} (${pago.jornada})`);
        }
        continue;
      }

      if (calles.length > 1) {
        totales.ambiguos += 1;
        if (muestras.ambiguos.length < MAX_MUESTRAS) {
          muestras.ambiguos.push(`${pago.numeroCasa} → ${calles.join(" | ")}`);
        }
        continue;
      }

      totales.resolubles += 1;
      if (!APPLY_CHANGES) continue;

      const resultado = await PagoBombona.updateOne(
        { _id: pago._id, ...sinCalle },
        { $set: { calle: calles[0] } },
      );
      if (resultado.modifiedCount === 1) totales.actualizados += 1;
    }

    console.log(
      `${APPLY_CHANGES ? "Backfill aplicado" : "Simulación (dry-run)"}: ` +
        `evaluados=${totales.evaluados}, resolubles=${totales.resolubles}, ` +
        `ambiguos=${totales.ambiguos}, sin coincidencia=${totales.sinCoincidencia}, ` +
        `actualizados=${totales.actualizados}.`,
    );

    if (muestras.ambiguos.length > 0) {
      console.log("Ambiguos (no se modifican):");
      for (const muestra of muestras.ambiguos) console.log(`  - casa ${muestra}`);
    }
    if (muestras.sinCoincidencia.length > 0) {
      console.log("Sin coincidencia en Habitante:");
      for (const muestra of muestras.sinCoincidencia) console.log(`  - casa ${muestra}`);
    }
    if (!APPLY_CHANGES && totales.resolubles > 0) {
      console.log("Para escribir los cambios, vuelva a ejecutar con --apply.");
    }
    if (totales.evaluados === MAX_EVALUADOS) {
      console.log(`Se alcanzó el límite de ${MAX_EVALUADOS} pagos evaluados; repita la ejecución.`);
    }
  } finally {
    await mongoose.disconnect();
  }
};

main().catch(async (error) => {
  console.error("No se pudo ejecutar el backfill de calle en pagos.", {
    name: error.name,
    code: error.code,
  });
  await mongoose.disconnect().catch(() => {});
  process.exitCode = 1;
});
