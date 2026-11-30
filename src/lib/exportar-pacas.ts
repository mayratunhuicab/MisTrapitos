// Exporta a un archivo de Excel toda la información relacionada con las pacas.
//
// Cada hoja es una tabla de la base de datos: la primera fila lleva los nombres de los
// campos tal como se guardan, y cada fila es un registro. Las columnas se arman a partir
// de los datos, así que un campo nuevo aparece en la exportación sin tocar este archivo.
// Las columnas de ID (pacaId, ventaId, apartadoId) permiten relacionar las tablas.

import {
  collection,
  collectionGroup,
  getDocsFromServer,
  query,
  type Firestore,
  type QueryConstraint,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import { format } from 'date-fns';

type Fila = Record<string, unknown>;

/** Excel no guarda zona horaria: se ajusta para que se lea la hora local. */
const aHoraLocal = (fecha: Date) => new Date(fecha.getTime() - fecha.getTimezoneOffset() * 60000);

function aCelda(valor: unknown): string | number | boolean | Date | null {
  if (valor === undefined || valor === null) return null;
  if (valor instanceof Date) return aHoraLocal(valor);
  if (typeof valor === 'object') {
    const conFecha = valor as { toDate?: () => Date };
    if (typeof conFecha.toDate === 'function') return aHoraLocal(conFecha.toDate());
    // Listas y datos anidados (p. ej. promociones) van como texto JSON.
    return JSON.stringify(valor);
  }
  return valor as string | number | boolean;
}

const numero = (valor: unknown) => Number(valor) || 0;
const centavos = (valor: number) => Math.round(valor * 100) / 100;

const fila = (doc: QueryDocumentSnapshot, relaciones: Fila = {}): Fila => ({
  id: doc.id,
  ...relaciones,
  ...doc.data(),
  // Las relaciones salen de la ruta del documento, que es la fuente confiable.
  ...relaciones,
});

// Mismo cálculo de "monto recuperado" que la pantalla de Inventario.
function resumenPorPaca(pacas: Fila[], prendas: Fila[], ventaItems: Fila[], apartados: Fila[], apartadoItems: Fila[]) {
  return pacas.map(paca => {
    const deLaPaca = (f: Fila) => f.pacaId === paca.id;
    const vendidos = ventaItems.filter(deLaPaca);
    const recuperadoVentas = vendidos.reduce((s, i) => s + numero(i.precioVenta) * numero(i.cantidad), 0);

    const recuperadoApartados = apartados.reduce((total, apartado) => {
      if (numero(apartado.totalApartado) <= 0) return total;
      const valorDeLaPaca = apartadoItems
        .filter(i => i.apartadoId === apartado.id && deLaPaca(i))
        .reduce((s, i) => s + numero(i.precioVenta) * numero(i.cantidad), 0);
      return total + numero(apartado.totalPagado) * (valorDeLaPaca / numero(apartado.totalApartado));
    }, 0);

    const apartadosVigentes = new Set(apartados.filter(a => a.estado !== 'CANCELADO').map(a => a.id));
    const costoTotal = numero(paca.costoPaca) + numero(paca.costoEnvio);
    const recuperado = recuperadoVentas + recuperadoApartados;

    return {
      pacaId: paca.id,
      idPersonalizado: paca.idPersonalizado,
      nombrePaca: paca.nombrePaca,
      etiqueta: paca.etiqueta,
      proveedor: paca.proveedor,
      fecha: paca.fecha,
      costoPaca: numero(paca.costoPaca),
      costoEnvio: numero(paca.costoEnvio),
      costoTotal: centavos(costoTotal),
      cantidadPrendas: numero(paca.cantidadPrendas),
      costoPorPrenda: numero(paca.cantidadPrendas) > 0 ? centavos(costoTotal / numero(paca.cantidadPrendas)) : 0,
      prendasRestantes: prendas.filter(deLaPaca).reduce((s, p) => s + numero(p.cantidad), 0),
      prendasVendidas: vendidos.reduce((s, i) => s + numero(i.cantidad), 0),
      prendasEnApartados: apartadoItems
        .filter(i => deLaPaca(i) && apartadosVigentes.has(i.apartadoId as string))
        .reduce((s, i) => s + numero(i.cantidad), 0),
      recuperadoVentas: centavos(recuperadoVentas),
      recuperadoApartados: centavos(recuperadoApartados),
      montoRecuperado: centavos(recuperado),
      ganancia: centavos(recuperado - costoTotal),
    };
  });
}

/**
 * Lee la base de datos y descarga el archivo.
 * @param filtros Condiciones que se aplican a todas las consultas.
 * @returns Cuántas filas quedaron en cada hoja.
 */
export async function exportarPacas(firestore: Firestore, filtros: QueryConstraint[] = []) {
  // Se lee directo del servidor: sin conexión es preferible fallar a exportar datos incompletos.
  const [pacasSnap, prendasSnap, ventasSnap, itemsSnap, apartadosSnap, pagosSnap] = await Promise.all([
    getDocsFromServer(query(collection(firestore, 'pacas'), ...filtros)),
    getDocsFromServer(query(collectionGroup(firestore, 'prendas'), ...filtros)),
    getDocsFromServer(query(collection(firestore, 'ventas'), ...filtros)),
    getDocsFromServer(query(collectionGroup(firestore, 'items'), ...filtros)),
    getDocsFromServer(query(collection(firestore, 'apartados'), ...filtros)),
    getDocsFromServer(query(collectionGroup(firestore, 'pagos'), ...filtros)),
  ]);

  const padre = (doc: QueryDocumentSnapshot) => doc.ref.parent.parent?.id;
  const raiz = (doc: QueryDocumentSnapshot) => doc.ref.path.split('/')[0];

  const pacas = pacasSnap.docs.map(d => fila(d));
  const prendas = prendasSnap.docs.map(d => fila(d, { pacaId: padre(d) }));
  const ventas = ventasSnap.docs.map(d => fila(d));
  const ventaItems = itemsSnap.docs.filter(d => raiz(d) === 'ventas').map(d => fila(d, { ventaId: padre(d) }));
  const apartados = apartadosSnap.docs.map(d => fila(d));
  const apartadoItems = itemsSnap.docs.filter(d => raiz(d) === 'apartados').map(d => fila(d, { apartadoId: padre(d) }));
  const pagos = pagosSnap.docs.map(d => fila(d, { apartadoId: padre(d) }));

  const hojas: { nombre: string; filas: Fila[]; primeras: string[] }[] = [
    { nombre: 'Resumen', filas: resumenPorPaca(pacas, prendas, ventaItems, apartados, apartadoItems), primeras: [] },
    { nombre: 'Pacas', filas: pacas, primeras: ['id', 'idPersonalizado', 'nombrePaca', 'fecha', 'etiqueta', 'proveedor', 'costoPaca', 'costoEnvio', 'cantidadPrendas'] },
    { nombre: 'Prendas', filas: prendas, primeras: ['id', 'pacaId', 'idPersonalizado', 'tipoPrenda', 'genero', 'talla', 'cantidadInicial', 'cantidad', 'precioVenta'] },
    { nombre: 'Ventas', filas: ventas, primeras: ['id', 'fecha', 'totalVenta', 'metodoPago'] },
    { nombre: 'VentaDetalle', filas: ventaItems, primeras: ['id', 'ventaId', 'pacaId', 'prendaId', 'idPersonalizado', 'tipoPrenda', 'genero', 'cantidad', 'precioVenta'] },
    { nombre: 'Apartados', filas: apartados, primeras: ['id', 'clienteNombre', 'clienteTelefono', 'fechaCreacion', 'fechaVencimiento', 'estado', 'totalApartado', 'totalPagado'] },
    { nombre: 'ApartadoDetalle', filas: apartadoItems, primeras: ['id', 'apartadoId', 'pacaId', 'prendaId', 'idPersonalizado', 'tipoPrenda', 'genero', 'cantidad', 'precioVenta'] },
    { nombre: 'ApartadoPagos', filas: pagos, primeras: ['id', 'apartadoId', 'fecha', 'monto', 'metodoPago'] },
  ];

  // La librería de Excel solo se descarga cuando se usa el botón.
  const { default: ExcelJS } = await import('exceljs');
  const libro = new ExcelJS.Workbook();

  for (const { nombre, filas, primeras } of hojas) {
    const presentes = new Set(filas.flatMap(f => Object.keys(f)));
    const columnas = [
      ...primeras,
      ...Array.from(presentes).filter(c => !primeras.includes(c)),
    ];
    // La hoja de resumen sin pacas no tiene columnas que mostrar.
    const hoja = libro.addWorksheet(nombre, { views: [{ state: 'frozen', ySplit: 1 }] });
    if (columnas.length === 0) continue;

    hoja.columns = columnas.map(columna => ({
      header: columna,
      key: columna,
      width: Math.min(40, Math.max(14, columna.length + 2)),
    }));
    filas.forEach(f => {
      const renglon = hoja.addRow(columnas.map(c => aCelda(f[c])));
      renglon.eachCell(celda => {
        if (celda.value instanceof Date) celda.numFmt = 'dd/mm/yyyy hh:mm';
      });
    });
    hoja.getRow(1).font = { bold: true };
    hoja.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: columnas.length } };
  }

  const contenido = await libro.xlsx.writeBuffer();
  const url = URL.createObjectURL(
    new Blob([contenido], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
  );
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = `pacas_${format(new Date(), 'yyyy-MM-dd_HHmm')}.xlsx`;
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);

  return Object.fromEntries(hojas.map(h => [h.nombre, h.filas.length]));
}
