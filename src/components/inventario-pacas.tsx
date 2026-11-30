"use client";

import { useRef, useState } from 'react';
import Link from 'next/link';
import { formatInTimeZone } from 'date-fns-tz';
import { Pencil, Shirt, ShoppingCart, Trash2, TrendingDown, TrendingUp } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

// Vista del inventario: lista corta de pacas y, al tocar una, todo su detalle.
// Aquí solo se muestra la información; los montos se calculan en la página de Inventario.

export type PacaInventario = {
  id: string;
  idPersonalizado: string;
  nombrePaca: string;
  etiqueta: string;
  proveedor: string;
  costoPaca: number;
  costoEnvio: number;
  cantidadPrendas: number;
  fecha: { seconds: number; nanoseconds: number } | Date;
  colorEtiqueta?: string;
  observaciones?: string;
  costoTotal: number;
  ventaPotencial: number;
  montoRecuperado: number;
  /** Recuperado menos costo total: negativa mientras no se recupera la inversión. */
  ganancia: number;
};

type Props<T> = {
  pacas: T[];
  isLoading: boolean;
  isDeleting: boolean;
  onEdit: (paca: T) => void;
  onDelete: (paca: T) => void;
};

// Pesos sin decimales cuando son cerrados ($8,275) y con centavos cuando los hay ($40.37).
const dinero = (valor: number) => {
  const centavos = Math.round((valor || 0) * 100) % 100 === 0 ? 0 : 2;
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
    minimumFractionDigits: centavos,
    maximumFractionDigits: centavos,
  }).format(valor || 0);
};

const costoPorPrenda = (paca: PacaInventario) =>
  paca.cantidadPrendas > 0 ? paca.costoTotal / paca.cantidadPrendas : 0;

const fechaDeIngreso = (paca: PacaInventario) => {
  if (!paca.fecha) return 'N/A';
  const fecha = 'seconds' in paca.fecha ? new Date(paca.fecha.seconds * 1000) : paca.fecha;
  return formatInTimeZone(fecha, 'UTC', 'dd/MM/yy');
};

// Lo que todavía falta cobrar para recuperar la inversión.
const porRecuperar = (paca: PacaInventario) =>
  Math.max(0, Math.round((paca.costoTotal - paca.montoRecuperado) * 100) / 100);

const idVisible = (paca: PacaInventario) => paca.idPersonalizado || paca.id.substring(0, 6);

// En celular cada fila usa dos renglones; desde "sm" son columnas como una tabla.
const COLUMNAS = 'grid grid-cols-[3rem_1fr_auto] sm:grid-cols-[3rem_minmax(0,1fr)_4.5rem_9rem] items-center gap-x-3 gap-y-1';

function Cifra({ titulo, valor, className }: { titulo: string; valor: string; className?: string }) {
  return (
    <div className={cn('rounded-lg bg-[#f3eadc] p-3', className)}>
      <p className="text-xs font-semibold opacity-80">{titulo}</p>
      <p className="text-2xl font-bold break-words">{valor}</p>
    </div>
  );
}

function Dato({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[8.5rem_1fr] gap-2">
      <dt className="text-black/60">{titulo}</dt>
      <dd className="font-semibold break-words">{children}</dd>
    </div>
  );
}

function DetallePaca({ paca, isDeleting, onEdit, onDelete }: { paca: PacaInventario; isDeleting: boolean; onEdit: () => void; onDelete: () => void }) {
  const falta = porRecuperar(paca);
  const avance = paca.costoTotal > 0 ? Math.min(100, (paca.montoRecuperado / paca.costoTotal) * 100) : 0;

  return (
    <div className="space-y-4 rounded-xl border-2 border-[#e8dcc4] bg-[#fffaf2] p-4 text-black">
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-md bg-[#2b2118] px-2 py-0.5 text-xs font-bold text-white">{idVisible(paca)}</span>
        <span className="flex items-center gap-1.5 rounded-full border border-black/60 px-2.5 py-0.5 text-xs font-semibold">
          <span className="h-3 w-3 rounded-full border border-black/30" style={{ backgroundColor: paca.colorEtiqueta || '#e55572' }} aria-hidden />
          {paca.etiqueta}
        </span>
      </div>
      <h2 className="text-2xl font-bold break-words">{paca.nombrePaca}</h2>

      <div className="grid grid-cols-2 gap-3">
        <Cifra titulo="Costo total" valor={dinero(paca.costoTotal)} />
        <Cifra titulo="Costo por prenda" valor={dinero(costoPorPrenda(paca))} />
        <Cifra titulo="Recuperado" valor={dinero(paca.montoRecuperado)} />
        <Cifra
          titulo={paca.ganancia >= 0 ? 'Ganancia' : 'Pérdida'}
          valor={dinero(paca.ganancia)}
          className={cn('text-white', paca.ganancia >= 0 ? 'bg-[#2f6b3a]' : 'bg-red-700')}
        />
      </div>

      <div className="space-y-1">
        <div
          className="h-3 overflow-hidden rounded-full bg-black/10"
          role="progressbar"
          aria-label="Inversión recuperada"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.floor(avance)}
        >
          <div className={cn('h-full', falta > 0 ? 'bg-[#cbb892]' : 'bg-[#4f8a5b]')} style={{ width: `${avance}%` }} />
        </div>
        <div className="flex justify-between gap-2 text-xs text-black/60">
          <span>{Math.floor(avance)}% de la inversión</span>
          <span>{falta > 0 ? `Faltan ${dinero(falta)} por recuperar` : 'Inversión recuperada'}</span>
        </div>
      </div>

      <dl className="space-y-1.5 text-sm">
        <Dato titulo="Proveedor">{paca.proveedor}</Dato>
        <Dato titulo="Fecha de ingreso">{fechaDeIngreso(paca)}</Dato>
        <Dato titulo="Prendas">{paca.cantidadPrendas}</Dato>
        <Dato titulo="Costo paca">{dinero(paca.costoPaca)}</Dato>
        <Dato titulo="Costo envío">{dinero(paca.costoEnvio)}</Dato>
        <Dato titulo="Venta estimada">{dinero(paca.ventaPotencial)}</Dato>
        <Dato titulo="Notas">
          <span className="whitespace-pre-wrap">{paca.observaciones || 'Sin notas'}</span>
        </Dato>
      </dl>

      <div className="grid grid-cols-2 gap-3">
        <Button asChild variant="destructive" className="text-black">
          <Link href="/dashboard/sales">
            <ShoppingCart className="mr-2 h-4 w-4" /> Registrar venta
          </Link>
        </Button>
        <Button variant="outline" className="bg-white text-black" onClick={onEdit}>
          <Pencil className="mr-2 h-4 w-4" /> Editar
        </Button>
        <Button asChild variant="outline" className="bg-white text-black">
          <Link href={`/dashboard/inventory/${paca.id}`}>
            <Shirt className="mr-2 h-4 w-4" /> Ver prendas
          </Link>
        </Button>
        <Button variant="ghost" className="text-red-700 hover:bg-red-100 hover:text-red-800" onClick={onDelete} disabled={isDeleting}>
          <Trash2 className="mr-2 h-4 w-4" /> Eliminar
        </Button>
      </div>
    </div>
  );
}

export function InventarioPacas<T extends PacaInventario>({ pacas, isLoading, isDeleting, onEdit, onDelete }: Props<T>) {
  const [idElegido, setIdElegido] = useState<string | null>(null);
  const detalleRef = useRef<HTMLDivElement>(null);
  // Sin elección (o si la elegida se eliminó) se muestra la primera de la lista.
  const elegida = pacas.find(p => p.id === idElegido) ?? pacas[0];

  const elegir = (id: string) => {
    setIdElegido(id);
    // En pantallas angostas el detalle queda arriba de la lista: se lleva la vista a él.
    if (window.matchMedia('(max-width: 1023px)').matches) {
      detalleRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  if (isLoading || !elegida) {
    return (
      <p className="rounded-xl bg-[#fffaf2] p-8 text-center text-lg font-semibold text-black">
        {isLoading ? 'Cargando pacas...' : 'Aún no hay pacas registradas. ¡Agrega la primera!'}
      </p>
    );
  }

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div className="order-2 space-y-2 lg:order-1">
        <div className={cn(COLUMNAS, 'hidden px-3 text-xs font-semibold text-black/60 sm:grid')}>
          <span>ID</span>
          <span>Paca</span>
          <span>Prendas</span>
          <span>Ganancia</span>
        </div>
        <ul className="space-y-2">
          {pacas.map(paca => {
            const activa = paca.id === elegida.id;
            const falta = porRecuperar(paca);
            return (
              <li key={paca.id}>
                <button
                  type="button"
                  onClick={() => elegir(paca.id)}
                  aria-pressed={activa}
                  className={cn(
                    COLUMNAS,
                    'w-full rounded-xl border-2 bg-[#fffaf2] p-3 text-left text-black transition-colors hover:border-black/40',
                    activa ? 'border-destructive shadow-md hover:border-destructive' : 'border-[#e8dcc4]',
                  )}
                >
                  <span className="row-span-2 flex h-12 w-12 items-center justify-center rounded-lg bg-[#2b2118] text-xs font-bold text-white sm:row-span-1">
                    {idVisible(paca)}
                  </span>
                  <span className="col-span-2 min-w-0 sm:col-span-1">
                    <span className="block text-sm font-bold break-words">{paca.nombrePaca}</span>
                    <span className="block text-xs text-black/60 break-words">{paca.etiqueta}</span>
                  </span>
                  <span className="text-sm font-semibold">
                    {paca.cantidadPrendas}
                    <span className="font-normal text-black/60 sm:hidden"> prendas</span>
                  </span>
                  <span className="text-right sm:text-left">
                    <span className={cn('flex items-center justify-end gap-1 text-sm font-bold sm:justify-start', paca.ganancia >= 0 ? 'text-green-800' : 'text-red-700')}>
                      {paca.ganancia >= 0 ? <TrendingUp className="h-4 w-4" aria-hidden /> : <TrendingDown className="h-4 w-4" aria-hidden />}
                      {dinero(paca.ganancia)}
                    </span>
                    <span className="block text-xs text-black/60">
                      {falta > 0 ? `Faltan ${dinero(falta)}` : 'Recuperada'}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      <div ref={detalleRef} className="order-1 scroll-mt-20 lg:sticky lg:top-4 lg:order-2 lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto">
        <DetallePaca paca={elegida} isDeleting={isDeleting} onEdit={() => onEdit(elegida)} onDelete={() => onDelete(elegida)} />
      </div>
    </div>
  );
}
