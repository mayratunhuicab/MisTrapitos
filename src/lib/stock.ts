// Una misma prenda puede venir en varios renglones (precio cambiado a mano en solo
// algunas piezas, o unidades con y sin precio de oferta). Antes de mover el stock hay
// que sumarlos: dentro de una transacción, dos `update` al mismo documento no se
// acumulan, el último reemplaza al anterior.

export type MovimientoStock = {
  pacaId: string;
  prendaId: string;
  idPersonalizado: string;
  cantidad: number;
};

/** Junta los renglones por prenda y suma sus cantidades. */
export function agruparPorPrenda(renglones: MovimientoStock[]): MovimientoStock[] {
  const porPrenda = new Map<string, MovimientoStock>();
  for (const r of renglones) {
    const key = `${r.pacaId}/${r.prendaId}`;
    const previo = porPrenda.get(key);
    if (previo) {
      previo.cantidad += Number(r.cantidad) || 0;
    } else {
      porPrenda.set(key, { ...r, cantidad: Number(r.cantidad) || 0 });
    }
  }
  return Array.from(porPrenda.values());
}
